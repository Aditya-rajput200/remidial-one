-- Class 3-12 Phase 3b: question versioning + independent review (2026-12-02).
-- docs/class-3-12-assessment-ecosystem.md, B4.
--
-- Additive. New: QuestionVersion, QuestionVersionObjective,
-- QuestionReviewEvent, enum QuestionReviewStatus, QuestionType.SEQUENCE.
-- Question gains difficultyLevel (1-5), currentVersionId, reviewedVersionId,
-- variantGroupId. AssessmentModuleQuestion and StudentQuestionAttempt gain a
-- nullable questionVersionId pin.
--
-- Backfill (end of file): every existing question gets version 1 = its
-- current content, reviewStatus DRAFT (nothing has been independently
-- reviewed yet, so none is pretended to be). Module questions of tests that
-- are already past DRAFT/REVIEW, and every existing attempt, are pinned to
-- that v1. The scoring lock guaranteed no scoring-field edits while those
-- tests were live, so v1 is what the students saw.
--
-- Hand-written, not modelled by Prisma: pg_trgm + a trigram index for
-- near-duplicate detection, and difficultyLevel CHECKs. Apply with
-- `npx prisma migrate deploy`, NOT `db push` (push would skip all of this).

-- CreateEnum
CREATE TYPE "QuestionReviewStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'NEEDS_CHANGES', 'APPROVED');

-- AlterEnum
ALTER TYPE "QuestionType" ADD VALUE 'SEQUENCE';

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "currentVersionId" TEXT,
ADD COLUMN     "difficultyLevel" SMALLINT NOT NULL DEFAULT 3,
ADD COLUMN     "reviewedVersionId" TEXT,
ADD COLUMN     "variantGroupId" TEXT;

-- AlterTable
ALTER TABLE "AssessmentModuleQuestion" ADD COLUMN     "questionVersionId" TEXT;

-- AlterTable
ALTER TABLE "StudentQuestionAttempt" ADD COLUMN     "questionVersionId" TEXT;

-- CreateTable
CREATE TABLE "QuestionVersion" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "reviewStatus" "QuestionReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "media" JSONB,
    "hint" TEXT,
    "explanation" TEXT,
    "workedSolution" TEXT,
    "rubric" JSONB,
    "markingScheme" JSONB,
    "difficulty" "QuestionDifficulty" NOT NULL,
    "difficultyLevel" SMALLINT NOT NULL,
    "cognitiveLevel" "CognitiveLevel" NOT NULL,
    "skills" "QuestionSkill"[] DEFAULT ARRAY[]::"QuestionSkill"[],
    "estimatedTimeSeconds" INTEGER NOT NULL,
    "defaultMarks" DECIMAL(6,2) NOT NULL,
    "defaultNegativeMarks" DECIMAL(6,2) NOT NULL,
    "source" "QuestionSource" NOT NULL,
    "sourceRef" JSONB,
    "isPYQ" BOOLEAN NOT NULL DEFAULT false,
    "contentHash" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,

    CONSTRAINT "QuestionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionVersionObjective" (
    "questionVersionId" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,

    CONSTRAINT "QuestionVersionObjective_pkey" PRIMARY KEY ("questionVersionId","objectiveId")
);

-- CreateTable
CREATE TABLE "QuestionReviewEvent" (
    "id" TEXT NOT NULL,
    "questionVersionId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "fromStatus" "QuestionReviewStatus" NOT NULL,
    "toStatus" "QuestionReviewStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestionVersion_reviewStatus_createdAt_idx" ON "QuestionVersion"("reviewStatus", "createdAt");

-- CreateIndex
CREATE INDEX "QuestionVersion_contentHash_idx" ON "QuestionVersion"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionVersion_questionId_versionNo_key" ON "QuestionVersion"("questionId", "versionNo");

-- CreateIndex
CREATE INDEX "QuestionVersionObjective_objectiveId_idx" ON "QuestionVersionObjective"("objectiveId");

-- CreateIndex
CREATE INDEX "QuestionReviewEvent_questionVersionId_createdAt_idx" ON "QuestionReviewEvent"("questionVersionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Question_currentVersionId_key" ON "Question"("currentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "Question_reviewedVersionId_key" ON "Question"("reviewedVersionId");

-- CreateIndex
CREATE INDEX "Question_difficultyLevel_idx" ON "Question"("difficultyLevel");

-- CreateIndex
CREATE INDEX "Question_variantGroupId_idx" ON "Question"("variantGroupId");

-- CreateIndex
CREATE INDEX "AssessmentModuleQuestion_questionVersionId_idx" ON "AssessmentModuleQuestion"("questionVersionId");

-- CreateIndex
CREATE INDEX "StudentQuestionAttempt_questionVersionId_idx" ON "StudentQuestionAttempt"("questionVersionId");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "QuestionVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_reviewedVersionId_fkey" FOREIGN KEY ("reviewedVersionId") REFERENCES "QuestionVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersionObjective" ADD CONSTRAINT "QuestionVersionObjective_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersionObjective" ADD CONSTRAINT "QuestionVersionObjective_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "LearningObjective"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReviewEvent" ADD CONSTRAINT "QuestionReviewEvent_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReviewEvent" ADD CONSTRAINT "QuestionReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentModuleQuestion" ADD CONSTRAINT "AssessmentModuleQuestion_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQuestionAttempt" ADD CONSTRAINT "StudentQuestionAttempt_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written ----------------------------------------------------------------

ALTER TABLE "Question" ADD CONSTRAINT "Question_difficultyLevel_check" CHECK ("difficultyLevel" BETWEEN 1 AND 5);
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_difficultyLevel_check" CHECK ("difficultyLevel" BETWEEN 1 AND 5);
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_versionNo_check" CHECK ("versionNo" >= 1);

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "Question_text_trgm_idx" ON "Question" USING gin ("text" gin_trgm_ops);

-- Backfill ------------------------------------------------------------------------

UPDATE "Question" SET "difficultyLevel" =
  CASE "difficulty" WHEN 'EASY' THEN 2 WHEN 'MEDIUM' THEN 3 WHEN 'HARD' THEN 4 ELSE 5 END;

INSERT INTO "QuestionVersion" (
  "id", "questionId", "versionNo", "reviewStatus", "type", "text", "content", "media", "hint", "explanation",
  "difficulty", "difficultyLevel", "cognitiveLevel", "skills", "estimatedTimeSeconds",
  "defaultMarks", "defaultNegativeMarks", "source", "createdById", "createdAt"
)
SELECT
  'qv1_' || q."id", q."id", 1, 'DRAFT', q."type", q."text", q."content", q."media", q."hint", q."explanation",
  q."difficulty", q."difficultyLevel", q."cognitiveLevel", q."skills", q."estimatedTimeSeconds",
  q."defaultMarks", q."defaultNegativeMarks", q."source", q."createdById", q."createdAt"
FROM "Question" q;

UPDATE "Question" SET "currentVersionId" = 'qv1_' || "id";

UPDATE "AssessmentModuleQuestion" amq
SET "questionVersionId" = 'qv1_' || amq."questionId"
FROM "AssessmentModule" m
JOIN "Assessment" a ON a."id" = m."assessmentId"
WHERE m."id" = amq."moduleId" AND a."status" NOT IN ('DRAFT', 'REVIEW');

UPDATE "StudentQuestionAttempt" SET "questionVersionId" = 'qv1_' || "questionId";
