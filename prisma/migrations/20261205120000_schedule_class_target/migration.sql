ALTER TABLE "ScheduleEntry"
  ADD COLUMN "academicClassId" UUID,
  ADD CONSTRAINT "ScheduleEntry_academicClassId_fkey"
    FOREIGN KEY ("academicClassId") REFERENCES "AcademicClass"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ScheduleEntry_academicClassId_idx" ON "ScheduleEntry"("academicClassId");
