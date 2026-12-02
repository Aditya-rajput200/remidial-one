-- Class 3-12 Phase 3c: generated assessments + practice mode (2026-12-02).
-- docs/class-3-12-assessment-ecosystem.md, B6-B8.
--
-- Additive only. Assessment gains kind (default MENTOR_SET = every existing
-- test), mode (default FORMAL), ownerStudentId (self-generated tests),
-- syllabusId and blueprint. AssessmentModuleQuestion gains the generator's
-- reasonCode/reasonDetail. StudentQuestionAttempt gains committedAt
-- (practice-mode lock). StudentAnswer gains seq (stale-autosave guard).
-- No backfill needed: the defaults describe every existing row exactly.
-- Apply with npx prisma migrate deploy (not db push).

-- CreateEnum
CREATE TYPE "AssessmentKind" AS ENUM ('MENTOR_SET', 'DIAGNOSTIC', 'PRACTICE', 'REMEDIAL', 'REVISION', 'CHAPTER', 'FULL_SYLLABUS', 'EXAM_READINESS', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AssessmentMode" AS ENUM ('FORMAL', 'PRACTICE');

-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN     "blueprint" JSONB,
ADD COLUMN     "kind" "AssessmentKind" NOT NULL DEFAULT 'MENTOR_SET',
ADD COLUMN     "mode" "AssessmentMode" NOT NULL DEFAULT 'FORMAL',
ADD COLUMN     "ownerStudentId" TEXT,
ADD COLUMN     "syllabusId" TEXT;

-- AlterTable
ALTER TABLE "AssessmentModuleQuestion" ADD COLUMN     "reasonCode" TEXT,
ADD COLUMN     "reasonDetail" TEXT;

-- AlterTable
ALTER TABLE "StudentQuestionAttempt" ADD COLUMN     "committedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StudentAnswer" ADD COLUMN     "seq" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Assessment_ownerStudentId_createdAt_idx" ON "Assessment"("ownerStudentId", "createdAt");

-- CreateIndex
CREATE INDEX "Assessment_kind_idx" ON "Assessment"("kind");

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_ownerStudentId_fkey" FOREIGN KEY ("ownerStudentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_syllabusId_fkey" FOREIGN KEY ("syllabusId") REFERENCES "Syllabus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

