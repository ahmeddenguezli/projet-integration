ALTER TABLE "AcademicClass"
  ADD COLUMN "capacity" INTEGER NOT NULL DEFAULT 30,
  ADD CONSTRAINT "AcademicClass_capacity_check" CHECK ("capacity" BETWEEN 1 AND 30);

ALTER TABLE "Exam"
  ADD COLUMN "academicClassId" UUID,
  ADD CONSTRAINT "Exam_academicClassId_fkey"
    FOREIGN KEY ("academicClassId") REFERENCES "AcademicClass"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Exam_academicClassId_idx" ON "Exam"("academicClassId");
