ALTER TABLE "ScheduleEntry"
ADD COLUMN "sessionType" VARCHAR(40) NOT NULL DEFAULT 'COURS';

ALTER TABLE "ScheduleEntry"
ADD COLUMN "groupId" UUID;

ALTER TABLE "AttendanceSession"
ADD COLUMN "scheduleEntryId" UUID;

ALTER TABLE "User"
ADD COLUMN "academicClassId" UUID,
ADD COLUMN "groupId" UUID,
ADD COLUMN "specialtyId" UUID;

ALTER TABLE "Course"
ADD COLUMN "academicYearId" UUID,
ADD COLUMN "semesterId" UUID,
ADD COLUMN "specialtyId" UUID,
ADD COLUMN "coefficient" DECIMAL(4,2) NOT NULL DEFAULT 1;

ALTER TABLE "Enrollment"
ADD COLUMN "academicYearId" UUID;

ALTER TABLE "StudyPlan"
ADD COLUMN "academicYearId" UUID;

ALTER TABLE "Room"
ADD COLUMN "buildingId" UUID;

ALTER TABLE "InternshipOffer"
ADD COLUMN "companyId" UUID;

CREATE TABLE "Building" (
    "id" UUID NOT NULL,
    "departmentId" UUID,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "campus" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Building_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Company" (
    "id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "sector" VARCHAR(120) NOT NULL,
    "location" VARCHAR(160) NOT NULL,
    "departmentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AcademicYear" (
    "id" UUID NOT NULL,
    "label" VARCHAR(20) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Semester" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Semester_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Specialty" (
    "id" UUID NOT NULL,
    "departmentId" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Specialty_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AcademicClass" (
    "id" UUID NOT NULL,
    "specialtyId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "yearLevel" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AcademicClass_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentGroup" (
    "id" UUID NOT NULL,
    "academicClassId" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StudentGroup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AcademicDeliberation" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "semesterId" UUID NOT NULL,
    "academicYear" VARCHAR(20) NOT NULL,
    "semester" INTEGER NOT NULL,
    "average" DECIMAL(5,2) NOT NULL,
    "decision" VARCHAR(80) NOT NULL,
    "comment" TEXT,
    "deliberatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AcademicDeliberation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AcademicCalendarEntry" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "entryType" VARCHAR(40) NOT NULL,
    "academicYear" VARCHAR(20) NOT NULL,
    "academicYearId" UUID NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "departmentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AcademicCalendarEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcademicYear_label_key" ON "AcademicYear"("label");
CREATE UNIQUE INDEX "Building_code_key" ON "Building"("code");
CREATE UNIQUE INDEX "Company_name_key" ON "Company"("name");
CREATE UNIQUE INDEX "Semester_academicYearId_number_key" ON "Semester"("academicYearId", "number");
CREATE UNIQUE INDEX "Specialty_departmentId_code_key" ON "Specialty"("departmentId", "code");
CREATE UNIQUE INDEX "AcademicClass_specialtyId_academicYearId_code_key" ON "AcademicClass"("specialtyId", "academicYearId", "code");
CREATE UNIQUE INDEX "StudentGroup_academicClassId_code_key" ON "StudentGroup"("academicClassId", "code");

CREATE UNIQUE INDEX "AcademicDeliberation_studentId_academicYear_semester_key"
ON "AcademicDeliberation"("studentId", "academicYear", "semester");

CREATE INDEX "AcademicDeliberation_academicYear_semester_decision_idx"
ON "AcademicDeliberation"("academicYear", "semester", "decision");

CREATE INDEX "AcademicCalendarEntry_academicYear_startsAt_idx"
ON "AcademicCalendarEntry"("academicYear", "startsAt");

CREATE INDEX "AcademicCalendarEntry_departmentId_startsAt_idx"
ON "AcademicCalendarEntry"("departmentId", "startsAt");

CREATE UNIQUE INDEX "AcademicCalendarEntry_title_academicYear_departmentId_key"
ON "AcademicCalendarEntry"("title", "academicYear", "departmentId");

CREATE INDEX "AcademicYear_isCurrent_startsAt_idx" ON "AcademicYear"("isCurrent", "startsAt");
CREATE INDEX "AcademicClass_academicYearId_yearLevel_idx" ON "AcademicClass"("academicYearId", "yearLevel");
CREATE INDEX "User_academicClassId_groupId_specialtyId_idx" ON "User"("academicClassId", "groupId", "specialtyId");
CREATE INDEX "Course_academicYearId_semesterId_specialtyId_idx" ON "Course"("academicYearId", "semesterId", "specialtyId");
CREATE INDEX "ScheduleEntry_groupId_idx" ON "ScheduleEntry"("groupId");
CREATE INDEX "Room_buildingId_capacity_idx" ON "Room"("buildingId", "capacity");
CREATE INDEX "AcademicCalendarEntry_academicYearId_startsAt_idx" ON "AcademicCalendarEntry"("academicYearId", "startsAt");

CREATE INDEX "AttendanceSession_scheduleEntryId_startsAt_idx"
ON "AttendanceSession"("scheduleEntryId", "startsAt");

ALTER TABLE "AttendanceSession"
ADD CONSTRAINT "AttendanceSession_scheduleEntryId_fkey"
FOREIGN KEY ("scheduleEntryId") REFERENCES "ScheduleEntry"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Building"
ADD CONSTRAINT "Building_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Company"
ADD CONSTRAINT "Company_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Room"
ADD CONSTRAINT "Room_buildingId_fkey"
FOREIGN KEY ("buildingId") REFERENCES "Building"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "InternshipOffer"
ADD CONSTRAINT "InternshipOffer_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Semester"
ADD CONSTRAINT "Semester_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Specialty"
ADD CONSTRAINT "Specialty_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicClass"
ADD CONSTRAINT "AcademicClass_specialtyId_fkey"
FOREIGN KEY ("specialtyId") REFERENCES "Specialty"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicClass"
ADD CONSTRAINT "AcademicClass_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentGroup"
ADD CONSTRAINT "StudentGroup_academicClassId_fkey"
FOREIGN KEY ("academicClassId") REFERENCES "AcademicClass"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "User"
ADD CONSTRAINT "User_academicClassId_fkey"
FOREIGN KEY ("academicClassId") REFERENCES "AcademicClass"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "User_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "StudentGroup"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "User_specialtyId_fkey"
FOREIGN KEY ("specialtyId") REFERENCES "Specialty"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Course"
ADD CONSTRAINT "Course_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "Course_semesterId_fkey"
FOREIGN KEY ("semesterId") REFERENCES "Semester"("id")
ON DELETE SET NULL ON UPDATE CASCADE,
ADD CONSTRAINT "Course_specialtyId_fkey"
FOREIGN KEY ("specialtyId") REFERENCES "Specialty"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Enrollment"
ADD CONSTRAINT "Enrollment_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StudyPlan"
ADD CONSTRAINT "StudyPlan_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ScheduleEntry"
ADD CONSTRAINT "ScheduleEntry_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "StudentGroup"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AcademicDeliberation"
ADD CONSTRAINT "AcademicDeliberation_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicDeliberation"
ADD CONSTRAINT "AcademicDeliberation_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicDeliberation"
ADD CONSTRAINT "AcademicDeliberation_semesterId_fkey"
FOREIGN KEY ("semesterId") REFERENCES "Semester"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicCalendarEntry"
ADD CONSTRAINT "AcademicCalendarEntry_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AcademicCalendarEntry"
ADD CONSTRAINT "AcademicCalendarEntry_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
