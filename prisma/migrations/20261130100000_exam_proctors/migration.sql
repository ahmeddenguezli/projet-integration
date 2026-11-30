CREATE TABLE "ExamProctor" (
    "id" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "professorId" UUID NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamProctor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExamProctor_examId_professorId_key"
ON "ExamProctor"("examId", "professorId");

CREATE INDEX "ExamProctor_professorId_examId_idx"
ON "ExamProctor"("professorId", "examId");

ALTER TABLE "ExamProctor"
ADD CONSTRAINT "ExamProctor_examId_fkey"
FOREIGN KEY ("examId") REFERENCES "Exam"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExamProctor"
ADD CONSTRAINT "ExamProctor_professorId_fkey"
FOREIGN KEY ("professorId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
