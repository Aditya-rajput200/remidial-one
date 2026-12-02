-- Class 3-12 phases 4-7 in one migration (2026-12-03).
-- docs/class-3-12-assessment-ecosystem.md, B5 / B9 / B12 / B14.
--
-- Additive only. Phase 4: MasteryEvidence, TopicMastery. Phase 5:
-- EvaluationQueueReason, EvaluationRevision, ReevaluationRequest/Status,
-- Evaluation.queueReason/rubricScores, AIEvaluation.criteria/confidence/
-- readability, QuestionVersion.passage(+Title). Phase 6: QuestionBookmark,
-- XpLedger, StudentBadge. Phase 7: NotificationType QUESTION_REVIEWED,
-- REEVALUATION_UPDATE. No backfill: mastery is built from results as they
-- are published (see scripts/rebuild-mastery.ts to seed from history).
-- Apply with npx prisma migrate deploy (the CLI now uses the direct URL).

-- Phase 7 also adds Recommendation.authorId (who wrote a TEACHER recommendation).
-- Hand-written CHECKs are at the end.
-- CreateEnum
CREATE TYPE "EvaluationQueueReason" AS ENUM ('NO_RUBRIC', 'LOW_CONFIDENCE', 'UNREADABLE', 'AI_DRAFT', 'REEVALUATION', 'MANUAL');

-- CreateEnum
CREATE TYPE "ReevaluationStatus" AS ENUM ('OPEN', 'ACCEPTED', 'REJECTED', 'RESOLVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'QUESTION_REVIEWED';
ALTER TYPE "NotificationType" ADD VALUE 'REEVALUATION_UPDATE';

-- AlterTable
ALTER TABLE "QuestionVersion" ADD COLUMN     "passage" TEXT,
ADD COLUMN     "passageTitle" TEXT;

-- AlterTable
ALTER TABLE "Evaluation" ADD COLUMN     "queueReason" "EvaluationQueueReason",
ADD COLUMN     "rubricScores" JSONB;

-- AlterTable
ALTER TABLE "AIEvaluation" ADD COLUMN     "confidence" DECIMAL(4,3),
ADD COLUMN     "criteria" JSONB,
ADD COLUMN     "readability" TEXT;

-- AlterTable
ALTER TABLE "Recommendation" ADD COLUMN     "authorId" TEXT;

-- CreateTable
CREATE TABLE "MasteryEvidence" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "questionAttemptId" TEXT NOT NULL,
    "difficultyLevel" SMALLINT NOT NULL,
    "credit" DECIMAL(5,4) NOT NULL,
    "assessmentKind" "AssessmentKind" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MasteryEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopicMastery" (
    "studentId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "level" SMALLINT NOT NULL DEFAULT 1,
    "score" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "evidenceCount" INTEGER NOT NULL DEFAULT 0,
    "distinctDays" INTEGER NOT NULL DEFAULT 0,
    "lastEvidenceAt" TIMESTAMP(3),
    "nextReviewAt" TIMESTAMP(3),
    "reachedLevelAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TopicMastery_pkey" PRIMARY KEY ("studentId","topicId")
);

-- CreateTable
CREATE TABLE "EvaluationRevision" (
    "id" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "previousMarks" DECIMAL(6,2),
    "newMarks" DECIMAL(6,2) NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvaluationRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReevaluationRequest" (
    "id" TEXT NOT NULL,
    "questionAttemptId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ReevaluationStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "ReevaluationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionBookmark" (
    "studentId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "questionAttemptId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionBookmark_pkey" PRIMARY KEY ("studentId","questionId")
);

-- CreateTable
CREATE TABLE "XpLedger" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentBadge" (
    "studentId" TEXT NOT NULL,
    "badgeCode" TEXT NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentBadge_pkey" PRIMARY KEY ("studentId","badgeCode")
);

-- CreateIndex
CREATE UNIQUE INDEX "MasteryEvidence_questionAttemptId_key" ON "MasteryEvidence"("questionAttemptId");

-- CreateIndex
CREATE INDEX "MasteryEvidence_studentId_topicId_occurredAt_idx" ON "MasteryEvidence"("studentId", "topicId", "occurredAt");

-- CreateIndex
CREATE INDEX "MasteryEvidence_topicId_idx" ON "MasteryEvidence"("topicId");

-- CreateIndex
CREATE INDEX "TopicMastery_studentId_nextReviewAt_idx" ON "TopicMastery"("studentId", "nextReviewAt");

-- CreateIndex
CREATE INDEX "TopicMastery_topicId_level_idx" ON "TopicMastery"("topicId", "level");

-- CreateIndex
CREATE INDEX "EvaluationRevision_evaluationId_createdAt_idx" ON "EvaluationRevision"("evaluationId", "createdAt");

-- CreateIndex
CREATE INDEX "ReevaluationRequest_status_createdAt_idx" ON "ReevaluationRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ReevaluationRequest_questionAttemptId_idx" ON "ReevaluationRequest"("questionAttemptId");

-- CreateIndex
CREATE INDEX "ReevaluationRequest_studentId_idx" ON "ReevaluationRequest"("studentId");

-- CreateIndex
CREATE INDEX "QuestionBookmark_studentId_createdAt_idx" ON "QuestionBookmark"("studentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "XpLedger_sourceKey_key" ON "XpLedger"("sourceKey");

-- CreateIndex
CREATE INDEX "XpLedger_studentId_createdAt_idx" ON "XpLedger"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasteryEvidence" ADD CONSTRAINT "MasteryEvidence_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasteryEvidence" ADD CONSTRAINT "MasteryEvidence_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasteryEvidence" ADD CONSTRAINT "MasteryEvidence_questionAttemptId_fkey" FOREIGN KEY ("questionAttemptId") REFERENCES "StudentQuestionAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicMastery" ADD CONSTRAINT "TopicMastery_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicMastery" ADD CONSTRAINT "TopicMastery_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvaluationRevision" ADD CONSTRAINT "EvaluationRevision_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvaluationRevision" ADD CONSTRAINT "EvaluationRevision_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReevaluationRequest" ADD CONSTRAINT "ReevaluationRequest_questionAttemptId_fkey" FOREIGN KEY ("questionAttemptId") REFERENCES "StudentQuestionAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReevaluationRequest" ADD CONSTRAINT "ReevaluationRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReevaluationRequest" ADD CONSTRAINT "ReevaluationRequest_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionBookmark" ADD CONSTRAINT "QuestionBookmark_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionBookmark" ADD CONSTRAINT "QuestionBookmark_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpLedger" ADD CONSTRAINT "XpLedger_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentBadge" ADD CONSTRAINT "StudentBadge_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written ------------------------------------------------------------
ALTER TABLE "TopicMastery" ADD CONSTRAINT "TopicMastery_level_check" CHECK ("level" BETWEEN 1 AND 5);
ALTER TABLE "TopicMastery" ADD CONSTRAINT "TopicMastery_score_check" CHECK ("score" >= 0 AND "score" <= 1);
ALTER TABLE "MasteryEvidence" ADD CONSTRAINT "MasteryEvidence_credit_check" CHECK ("credit" >= 0 AND "credit" <= 1);
ALTER TABLE "MasteryEvidence" ADD CONSTRAINT "MasteryEvidence_difficulty_check" CHECK ("difficultyLevel" BETWEEN 1 AND 5);
