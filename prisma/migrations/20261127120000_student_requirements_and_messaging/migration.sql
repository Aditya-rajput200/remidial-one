-- Phase 1 (enhancement plan docs/enhancement-audit-and-plan.md):
-- counsellor/onboarding fields on StudentProfile, StudentSubjectRequirement,
-- real student<->teacher messaging, and the full NotificationType vocabulary.
-- Fully additive: no column is dropped, altered, or back-filled.

-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'DROPPED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'STUDENT_ONBOARDED';
ALTER TYPE "NotificationType" ADD VALUE 'TEACHER_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE 'PARENT_LINKED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_SCHEDULED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_RESCHEDULED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_COMPLETED';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_FAILED';
ALTER TYPE "NotificationType" ADD VALUE 'PACKAGE_ACTIVATED';
ALTER TYPE "NotificationType" ADD VALUE 'PACKAGE_LOW_BALANCE';
ALTER TYPE "NotificationType" ADD VALUE 'PACKAGE_EXPIRING';
ALTER TYPE "NotificationType" ADD VALUE 'NEW_MESSAGE';
ALTER TYPE "NotificationType" ADD VALUE 'NEW_NOTE';
ALTER TYPE "NotificationType" ADD VALUE 'NEW_ASSESSMENT';
ALTER TYPE "NotificationType" ADD VALUE 'ASSESSMENT_RESULT';
ALTER TYPE "NotificationType" ADD VALUE 'PROGRESS_REPORT';

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "assignedCounsellorId" TEXT,
ADD COLUMN     "board" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "onboardedAt" TIMESTAMP(3),
ADD COLUMN     "onboardedById" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "school" TEXT,
ADD COLUMN     "whatsapp" TEXT;

-- CreateTable
CREATE TABLE "StudentSubjectRequirement" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "gradeLabel" TEXT,
    "goals" TEXT,
    "classesPerWeek" INTEGER NOT NULL DEFAULT 1,
    "preferredSlots" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "assignedMentorId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "assignedById" TEXT,
    "status" "RequirementStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentSubjectRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageThread" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "subjectId" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentSubjectRequirement_assignedMentorId_idx" ON "StudentSubjectRequirement"("assignedMentorId");

-- CreateIndex
CREATE INDEX "StudentSubjectRequirement_status_idx" ON "StudentSubjectRequirement"("status");

-- CreateIndex
CREATE UNIQUE INDEX "StudentSubjectRequirement_studentId_subjectId_key" ON "StudentSubjectRequirement"("studentId", "subjectId");

-- CreateIndex
CREATE INDEX "MessageThread_studentId_lastMessageAt_idx" ON "MessageThread"("studentId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "MessageThread_mentorId_lastMessageAt_idx" ON "MessageThread"("mentorId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "MessageThread_studentId_mentorId_key" ON "MessageThread"("studentId", "mentorId");

-- CreateIndex
CREATE INDEX "Message_threadId_createdAt_idx" ON "Message"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "Message_threadId_readAt_idx" ON "Message"("threadId", "readAt");

-- CreateIndex
CREATE INDEX "StudentProfile_assignedCounsellorId_idx" ON "StudentProfile"("assignedCounsellorId");

-- CreateIndex
CREATE INDEX "StudentProfile_onboardedAt_idx" ON "StudentProfile"("onboardedAt");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_assignedCounsellorId_fkey" FOREIGN KEY ("assignedCounsellorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_onboardedById_fkey" FOREIGN KEY ("onboardedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRequirement" ADD CONSTRAINT "StudentSubjectRequirement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRequirement" ADD CONSTRAINT "StudentSubjectRequirement_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRequirement" ADD CONSTRAINT "StudentSubjectRequirement_assignedMentorId_fkey" FOREIGN KEY ("assignedMentorId") REFERENCES "MentorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRequirement" ADD CONSTRAINT "StudentSubjectRequirement_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageThread" ADD CONSTRAINT "MessageThread_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageThread" ADD CONSTRAINT "MessageThread_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageThread" ADD CONSTRAINT "MessageThread_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "MessageThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

