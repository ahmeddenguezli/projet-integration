-- Keep existing classes while giving legacy case-only duplicates distinct codes.
WITH ranked_classes AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "specialtyId", "academicYearId", LOWER("code")
      ORDER BY "createdAt", "id"
    ) AS duplicate_number
  FROM "AcademicClass"
)
UPDATE "AcademicClass" AS academic_class
SET "code" = LEFT(academic_class."code", 30) || '-' ||
  SUBSTRING(REPLACE(academic_class."id"::TEXT, '-', ''), 1, 8)
FROM ranked_classes
WHERE ranked_classes."id" = academic_class."id"
  AND ranked_classes.duplicate_number > 1;

CREATE UNIQUE INDEX "AcademicClass_specialtyId_academicYearId_lower_code_key"
  ON "AcademicClass" ("specialtyId", "academicYearId", LOWER("code"));
