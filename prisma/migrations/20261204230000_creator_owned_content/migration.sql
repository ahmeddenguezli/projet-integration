ALTER TABLE "ScheduleEntry" ADD COLUMN "createdById" UUID;
ALTER TABLE "Exam" ADD COLUMN "createdById" UUID;
ALTER TABLE "InternshipOffer" ADD COLUMN "createdById" UUID;

ALTER TABLE "ScheduleEntry"
  ADD CONSTRAINT "ScheduleEntry_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Exam"
  ADD CONSTRAINT "Exam_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InternshipOffer"
  ADD CONSTRAINT "InternshipOffer_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ScheduleEntry_createdById_idx" ON "ScheduleEntry"("createdById");
CREATE INDEX "Exam_createdById_idx" ON "Exam"("createdById");
CREATE INDEX "InternshipOffer_createdById_idx" ON "InternshipOffer"("createdById");
