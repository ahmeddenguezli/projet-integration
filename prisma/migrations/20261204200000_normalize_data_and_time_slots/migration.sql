-- Normalisation des données :
--   * suppression des colonnes texte qui dupliquaient une relation
--     (année universitaire, semestre, filière, groupe, bâtiment, entreprise, département de séance) ;
--   * remplacement des heures libres par des créneaux S1…S6 (1 h 30, pause de 5 min).
-- Les données existantes sont reprises avant la suppression des anciennes colonnes.

-- ---------------------------------------------------------------------------
-- 1. Années universitaires et semestres référencés uniquement par leur libellé
-- ---------------------------------------------------------------------------
INSERT INTO "AcademicYear" ("id", "label", "startsAt", "endsAt", "isCurrent", "updatedAt")
SELECT gen_random_uuid(),
       labels.label,
       make_timestamp(substr(labels.label, 1, 4)::int, 9, 1, 0, 0, 0),
       make_timestamp(substr(labels.label, 1, 4)::int + 1, 8, 31, 0, 0, 0),
       false,
       CURRENT_TIMESTAMP
FROM (
  SELECT "academicYear" AS label FROM "Course"
  UNION SELECT "academicYear" FROM "Enrollment"
  UNION SELECT "academicYear" FROM "StudyPlan"
  UNION SELECT "academicYear" FROM "AcademicCalendarEntry"
  UNION SELECT "academicYear" FROM "AcademicDeliberation"
) AS labels
WHERE labels.label ~ '^\d{4}-\d{4}$'
  AND NOT EXISTS (SELECT 1 FROM "AcademicYear" y WHERE y."label" = labels.label);

INSERT INTO "Semester" ("id", "academicYearId", "number", "name", "startsAt", "endsAt", "updatedAt")
SELECT gen_random_uuid(),
       y."id",
       c."semester",
       'Semestre ' || c."semester",
       CASE WHEN c."semester" % 2 = 1 THEN y."startsAt" ELSE y."startsAt" + INTERVAL '5 months' END,
       CASE WHEN c."semester" % 2 = 1 THEN y."startsAt" + INTERVAL '5 months' - INTERVAL '1 day' ELSE y."endsAt" END,
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "academicYear", "semester" FROM "Course") c
JOIN "AcademicYear" y ON y."label" = c."academicYear"
WHERE NOT EXISTS (
  SELECT 1 FROM "Semester" s WHERE s."academicYearId" = y."id" AND s."number" = c."semester"
);

UPDATE "Course" c
SET "academicYearId" = y."id"
FROM "AcademicYear" y
WHERE c."academicYearId" IS NULL AND y."label" = c."academicYear";

UPDATE "Course" c
SET "semesterId" = s."id"
FROM "Semester" s
WHERE c."semesterId" IS NULL
  AND s."academicYearId" = c."academicYearId"
  AND s."number" = c."semester";

UPDATE "Enrollment" e
SET "academicYearId" = y."id"
FROM "AcademicYear" y
WHERE e."academicYearId" IS NULL AND y."label" = e."academicYear";

-- ---------------------------------------------------------------------------
-- 2. Plans d'études : la filière devient une spécialité
-- ---------------------------------------------------------------------------
INSERT INTO "Specialty" ("id", "departmentId", "code", "name", "updatedAt")
SELECT gen_random_uuid(),
       p."departmentId",
       upper(left(regexp_replace(p."program", '[^A-Za-z0-9]+', '-', 'g'), 24)) || '-' || substr(md5(p."program"), 1, 5),
       p."program",
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "departmentId", "program" FROM "StudyPlan") p
WHERE NOT EXISTS (
  SELECT 1 FROM "Specialty" s WHERE s."departmentId" = p."departmentId" AND s."name" = p."program"
);

ALTER TABLE "StudyPlan" ADD COLUMN "specialtyId" UUID;

UPDATE "StudyPlan" p
SET "specialtyId" = s."id"
FROM "Specialty" s
WHERE s."departmentId" = p."departmentId" AND s."name" = p."program";

UPDATE "StudyPlan" p
SET "academicYearId" = y."id"
FROM "AcademicYear" y
WHERE p."academicYearId" IS NULL AND y."label" = p."academicYear";

-- ---------------------------------------------------------------------------
-- 3. Salles et offres : bâtiment et entreprise deviennent obligatoires
-- ---------------------------------------------------------------------------
INSERT INTO "Building" ("id", "code", "name", "campus", "updatedAt")
SELECT gen_random_uuid(),
       'BAT-' || substr(md5(r."building"), 1, 8),
       r."building",
       'ISET de Radès',
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "building" FROM "Room" WHERE "buildingId" IS NULL) r
WHERE NOT EXISTS (SELECT 1 FROM "Building" b WHERE b."name" = r."building");

UPDATE "Room" r
SET "buildingId" = (SELECT b."id" FROM "Building" b WHERE b."name" = r."building" ORDER BY b."createdAt" LIMIT 1)
WHERE r."buildingId" IS NULL;

INSERT INTO "Company" ("id", "name", "sector", "location", "departmentId", "updatedAt")
SELECT gen_random_uuid(), o."company", 'Non précisé', o."location", o."departmentId", CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON ("company") "company", "location", "departmentId"
  FROM "InternshipOffer"
  WHERE "companyId" IS NULL
  ORDER BY "company", "createdAt"
) o
WHERE NOT EXISTS (SELECT 1 FROM "Company" c WHERE c."name" = o."company");

UPDATE "InternshipOffer" o
SET "companyId" = c."id"
FROM "Company" c
WHERE o."companyId" IS NULL AND c."name" = o."company";

-- ---------------------------------------------------------------------------
-- 4. Séances : groupe par identifiant et créneau S1…S6
-- ---------------------------------------------------------------------------
ALTER TABLE "ScheduleEntry" ADD COLUMN "slot" INTEGER;

UPDATE "ScheduleEntry" e
SET "groupId" = g."id"
FROM "Course" c, "StudentGroup" g
JOIN "AcademicClass" ac ON ac."id" = g."academicClassId"
JOIN "Specialty" sp ON sp."id" = ac."specialtyId"
WHERE e."groupId" IS NULL
  AND e."groupName" IS NOT NULL
  AND c."id" = e."courseId"
  AND g."code" = e."groupName"
  AND sp."departmentId" = c."departmentId";

-- Créneau le plus proche de l'heure de début (S1 = 08:30, un créneau tous les 95 min).
UPDATE "ScheduleEntry"
SET "slot" = LEAST(6, GREATEST(1,
  ROUND((EXTRACT(HOUR FROM "startsAt") * 60 + EXTRACT(MINUTE FROM "startsAt") - 510) / 95.0)::int + 1
));

-- Deux anciennes séances ramenées au même créneau pour le même cours/groupe : on ne garde que la première.
DELETE FROM "ScheduleEntry" e
USING "ScheduleEntry" keep
WHERE e."id" <> keep."id"
  AND e."courseId" = keep."courseId"
  AND e."weekday" = keep."weekday"
  AND e."slot" = keep."slot"
  AND e."groupId" IS NOT DISTINCT FROM keep."groupId"
  AND (e."createdAt", e."id") > (keep."createdAt", keep."id");

-- ---------------------------------------------------------------------------
-- 5. Examens : date + créneau
-- ---------------------------------------------------------------------------
ALTER TABLE "Exam" ADD COLUMN "examDate" DATE, ADD COLUMN "slot" INTEGER;

UPDATE "Exam"
SET "examDate" = "startsAt"::date,
    "slot" = LEAST(6, GREATEST(1,
      ROUND((EXTRACT(HOUR FROM "startsAt") * 60 + EXTRACT(MINUTE FROM "startsAt") - 510) / 95.0)::int + 1
    ));

-- ---------------------------------------------------------------------------
-- 6. Contraintes, index et suppression des colonnes redondantes
-- ---------------------------------------------------------------------------
ALTER TABLE "Course" ALTER COLUMN "semesterId" SET NOT NULL;
ALTER TABLE "Enrollment" ALTER COLUMN "academicYearId" SET NOT NULL;
ALTER TABLE "StudyPlan" ALTER COLUMN "academicYearId" SET NOT NULL, ALTER COLUMN "specialtyId" SET NOT NULL;
ALTER TABLE "Room" ALTER COLUMN "buildingId" SET NOT NULL;
ALTER TABLE "InternshipOffer" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "ScheduleEntry" ALTER COLUMN "slot" SET NOT NULL;
ALTER TABLE "Exam" ALTER COLUMN "examDate" SET NOT NULL, ALTER COLUMN "slot" SET NOT NULL;

ALTER TABLE "Course" DROP CONSTRAINT "Course_semesterId_fkey";
ALTER TABLE "Course"
  ADD CONSTRAINT "Course_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Enrollment" DROP CONSTRAINT "Enrollment_academicYearId_fkey";
ALTER TABLE "Enrollment"
  ADD CONSTRAINT "Enrollment_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StudyPlan" DROP CONSTRAINT "StudyPlan_academicYearId_fkey";
ALTER TABLE "StudyPlan"
  ADD CONSTRAINT "StudyPlan_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "StudyPlan_specialtyId_fkey" FOREIGN KEY ("specialtyId") REFERENCES "Specialty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Room" DROP CONSTRAINT "Room_buildingId_fkey";
ALTER TABLE "Room"
  ADD CONSTRAINT "Room_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InternshipOffer" DROP CONSTRAINT "InternshipOffer_companyId_fkey";
ALTER TABLE "InternshipOffer"
  ADD CONSTRAINT "InternshipOffer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP INDEX IF EXISTS "Course_departmentId_academicYear_semester_idx";
DROP INDEX IF EXISTS "Enrollment_studentId_courseId_academicYear_key";
DROP INDEX IF EXISTS "Enrollment_courseId_groupName_idx";
DROP INDEX IF EXISTS "StudyPlan_program_academicYear_departmentId_key";
DROP INDEX IF EXISTS "ScheduleEntry_courseId_weekday_startsAt_groupName_key";
DROP INDEX IF EXISTS "ScheduleEntry_departmentId_weekday_startsAt_idx";
DROP INDEX IF EXISTS "Exam_courseId_startsAt_idx";
DROP INDEX IF EXISTS "AcademicDeliberation_studentId_academicYear_semester_key";
DROP INDEX IF EXISTS "AcademicDeliberation_academicYear_semester_decision_idx";
DROP INDEX IF EXISTS "AcademicCalendarEntry_title_academicYear_departmentId_key";
DROP INDEX IF EXISTS "AcademicCalendarEntry_academicYear_startsAt_idx";

ALTER TABLE "ScheduleEntry" DROP CONSTRAINT IF EXISTS "ScheduleEntry_departmentId_fkey";

ALTER TABLE "User" DROP COLUMN "program", DROP COLUMN "yearLevel", DROP COLUMN "groupName";
ALTER TABLE "Course" DROP COLUMN "semester", DROP COLUMN "academicYear", DROP COLUMN "program", DROP COLUMN "academicYearId";
ALTER TABLE "Enrollment" DROP COLUMN "academicYear", DROP COLUMN "groupName";
ALTER TABLE "StudyPlan" DROP COLUMN "program", DROP COLUMN "academicYear";
ALTER TABLE "Room" DROP COLUMN "building";
ALTER TABLE "ScheduleEntry" DROP COLUMN "departmentId", DROP COLUMN "startsAt", DROP COLUMN "endsAt", DROP COLUMN "groupName";
ALTER TABLE "Exam" DROP COLUMN "startsAt", DROP COLUMN "durationMin";
ALTER TABLE "AcademicDeliberation" DROP COLUMN "academicYear", DROP COLUMN "semester", DROP COLUMN "academicYearId";
ALTER TABLE "AcademicCalendarEntry" DROP COLUMN "academicYear";
ALTER TABLE "InternshipOffer" DROP COLUMN "company";

CREATE INDEX "Course_departmentId_semesterId_idx" ON "Course"("departmentId", "semesterId");
CREATE INDEX "Course_semesterId_specialtyId_idx" ON "Course"("semesterId", "specialtyId");
CREATE UNIQUE INDEX "Enrollment_studentId_courseId_academicYearId_key" ON "Enrollment"("studentId", "courseId", "academicYearId");
CREATE INDEX "Enrollment_courseId_idx" ON "Enrollment"("courseId");
CREATE UNIQUE INDEX "StudyPlan_specialtyId_academicYearId_departmentId_key" ON "StudyPlan"("specialtyId", "academicYearId", "departmentId");
CREATE UNIQUE INDEX "ScheduleEntry_courseId_weekday_slot_groupId_key" ON "ScheduleEntry"("courseId", "weekday", "slot", "groupId");
CREATE INDEX "ScheduleEntry_weekday_slot_idx" ON "ScheduleEntry"("weekday", "slot");
CREATE INDEX "Exam_courseId_examDate_idx" ON "Exam"("courseId", "examDate");
CREATE INDEX "Exam_examDate_slot_idx" ON "Exam"("examDate", "slot");
CREATE UNIQUE INDEX "AcademicDeliberation_studentId_semesterId_key" ON "AcademicDeliberation"("studentId", "semesterId");
CREATE INDEX "AcademicDeliberation_semesterId_decision_idx" ON "AcademicDeliberation"("semesterId", "decision");
CREATE UNIQUE INDEX "AcademicCalendarEntry_title_academicYearId_departmentId_key" ON "AcademicCalendarEntry"("title", "academicYearId", "departmentId");
