DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "StudentGroup"
    GROUP BY "academicClassId"
    HAVING COUNT(*) > 2
  ) THEN
    RAISE EXCEPTION 'Cannot standardize class groups: at least one class has more than two groups.';
  END IF;
END $$;

UPDATE "StudentGroup"
SET "code" = 'TMP-' || LEFT(REPLACE("id"::text, '-', ''), 32);

WITH ranked_groups AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "academicClassId" ORDER BY "id") AS group_number
  FROM "StudentGroup"
)
UPDATE "StudentGroup" AS student_group
SET "code" = 'GRP ' || ranked_groups.group_number
FROM ranked_groups
WHERE student_group."id" = ranked_groups."id";

INSERT INTO "StudentGroup" ("id", "academicClassId", "code", "createdAt", "updatedAt")
SELECT
  gen_random_uuid(),
  academic_class."id",
  required_group."code",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "AcademicClass" AS academic_class
CROSS JOIN (VALUES ('GRP 1'), ('GRP 2')) AS required_group("code")
WHERE NOT EXISTS (
  SELECT 1
  FROM "StudentGroup" AS existing_group
  WHERE existing_group."academicClassId" = academic_class."id"
    AND existing_group."code" = required_group."code"
)
ON CONFLICT ("academicClassId", "code") DO NOTHING;
