-- Lead-to-learning (2026-12-01). Additive: new enums/tables/nullable columns,
-- one DROP NOT NULL (CounsellingRequest.email), and a stage backfill from the
-- legacy LeadStatus at the end. Nothing is dropped or renamed.

-- CreateEnum
CREATE TYPE "LeadStage" AS ENUM ('NEW_INQUIRY', 'ASSIGNED', 'CONTACTED', 'COUNSELLING', 'REQUIREMENTS_COLLECTED', 'EBOOK_DOWNLOADED', 'DEMO_REQUESTED', 'DEMO_BOOKED', 'DEMO_COMPLETED', 'PACKAGE_SELECTED', 'PAYMENT_PENDING', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "LeadType" AS ENUM ('PARENT', 'STUDENT', 'TEACHER', 'OTHER');

-- CreateEnum
CREATE TYPE "LeadResidency" AS ENUM ('INDIA', 'NRI', 'INTERNATIONAL');

-- CreateEnum
CREATE TYPE "PriorityLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "DemoStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "StudentQueryCategory" AS ENUM ('DOUBT', 'EXTRA_CLASS', 'TIMING_CHANGE', 'TEACHER_CHANGE', 'TEST_HELP', 'PAYMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "StudentQueryStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'LEAD_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE 'DEMO_SCHEDULED';
ALTER TYPE "NotificationType" ADD VALUE 'DEMO_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE 'STUDENT_QUERY';
ALTER TYPE "NotificationType" ADD VALUE 'STUDENT_QUERY_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_FEEDBACK';

-- AlterTable
ALTER TABLE "MentorProfile" ADD COLUMN     "maxClassesPerDay" INTEGER,
ADD COLUMN     "maxStudents" INTEGER,
ADD COLUMN     "timezone" TEXT;

-- AlterTable
ALTER TABLE "ParentProfile" ADD COLUMN     "city" TEXT,
ADD COLUMN     "communicationPreference" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "whatsapp" TEXT;

-- AlterTable
ALTER TABLE "CounsellingRequest" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "assignedCounselorId" TEXT,
ADD COLUMN     "board" TEXT,
ADD COLUMN     "budget" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "communicationPreference" TEXT,
ADD COLUMN     "convertedAt" TIMESTAMP(3),
ADD COLUMN     "convertedStudentId" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "demoRequestedAt" TIMESTAMP(3),
ADD COLUMN     "ebookDownloadedAt" TIMESTAMP(3),
ADD COLUMN     "expectedStartDate" TIMESTAMP(3),
ADD COLUMN     "interestedPackageId" TEXT,
ADD COLUMN     "leadNumber" SERIAL NOT NULL,
ADD COLUMN     "leadType" "LeadType" NOT NULL DEFAULT 'PARENT',
ADD COLUMN     "learningGoals" TEXT,
ADD COLUMN     "learningMode" TEXT,
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "preferredLanguage" TEXT,
ADD COLUMN     "preferredSlots" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "priority" "PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN     "residency" "LeadResidency",
ADD COLUMN     "school" TEXT,
ADD COLUMN     "selectedPackageId" TEXT,
ADD COLUMN     "source" TEXT,
ADD COLUMN     "sourceDetail" TEXT,
ADD COLUMN     "stage" "LeadStage" NOT NULL DEFAULT 'NEW_INQUIRY',
ADD COLUMN     "stageChangedAt" TIMESTAMP(3),
ADD COLUMN     "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "timezone" TEXT,
ADD COLUMN     "transferredAt" TIMESTAMP(3),
ADD COLUMN     "whatsapp" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ContactMessage" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "transferredAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TeacherLead" ADD COLUMN     "sourceContactMessageId" TEXT,
ADD COLUMN     "sourceCounsellingRequestId" TEXT;

-- CreateTable
CREATE TABLE "LeadStageEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "fromStage" "LeadStage",
    "toStage" "LeadStage" NOT NULL,
    "automatic" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadStageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoClass" (
    "id" TEXT NOT NULL,
    "demoNumber" SERIAL NOT NULL,
    "leadId" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "gradeLabel" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 45,
    "mode" TEXT NOT NULL DEFAULT 'ONLINE',
    "meetingUrl" TEXT,
    "instructions" TEXT,
    "status" "DemoStatus" NOT NULL DEFAULT 'SCHEDULED',
    "bookedById" TEXT,
    "rescheduledFromId" TEXT,
    "cancelReason" TEXT,
    "completedAt" TIMESTAMP(3),
    "counselorFeedback" TEXT,
    "teacherFeedback" TEXT,
    "teacherRating" INTEGER,
    "familyFeedback" TEXT,
    "familyRating" INTEGER,
    "nextAction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDeliveryLog" (
    "id" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" "EmailDeliveryStatus" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailDeliveryLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentQuery" (
    "id" TEXT NOT NULL,
    "queryNumber" SERIAL NOT NULL,
    "studentId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "subjectId" TEXT,
    "category" "StudentQueryCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
    "status" "StudentQueryStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToId" TEXT,
    "resolutionNotes" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentQuery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentQueryEvent" (
    "id" TEXT NOT NULL,
    "queryId" TEXT NOT NULL,
    "actorId" TEXT,
    "fromStatus" "StudentQueryStatus",
    "toStatus" "StudentQueryStatus",
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentQueryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassFeedback" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "teachingQuality" INTEGER NOT NULL,
    "clarity" INTEGER NOT NULL,
    "punctuality" INTEGER NOT NULL,
    "overall" INTEGER NOT NULL,
    "review" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentorUnavailability" (
    "id" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MentorUnavailability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadStageEvent_requestId_createdAt_idx" ON "LeadStageEvent"("requestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DemoClass_demoNumber_key" ON "DemoClass"("demoNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DemoClass_rescheduledFromId_key" ON "DemoClass"("rescheduledFromId");

-- CreateIndex
CREATE INDEX "DemoClass_leadId_idx" ON "DemoClass"("leadId");

-- CreateIndex
CREATE INDEX "DemoClass_mentorId_scheduledAt_idx" ON "DemoClass"("mentorId", "scheduledAt");

-- CreateIndex
CREATE INDEX "DemoClass_scheduledAt_status_idx" ON "DemoClass"("scheduledAt", "status");

-- CreateIndex
CREATE INDEX "EmailDeliveryLog_entityType_entityId_idx" ON "EmailDeliveryLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "EmailDeliveryLog_status_createdAt_idx" ON "EmailDeliveryLog"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentQuery_queryNumber_key" ON "StudentQuery"("queryNumber");

-- CreateIndex
CREATE INDEX "StudentQuery_studentId_createdAt_idx" ON "StudentQuery"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentQuery_status_createdAt_idx" ON "StudentQuery"("status", "createdAt");

-- CreateIndex
CREATE INDEX "StudentQuery_assignedToId_idx" ON "StudentQuery"("assignedToId");

-- CreateIndex
CREATE INDEX "StudentQueryEvent_queryId_createdAt_idx" ON "StudentQueryEvent"("queryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClassFeedback_bookingId_key" ON "ClassFeedback"("bookingId");

-- CreateIndex
CREATE INDEX "ClassFeedback_mentorId_createdAt_idx" ON "ClassFeedback"("mentorId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassFeedback_studentId_idx" ON "ClassFeedback"("studentId");

-- CreateIndex
CREATE INDEX "MentorUnavailability_mentorId_startsAt_idx" ON "MentorUnavailability"("mentorId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "CounsellingRequest_leadNumber_key" ON "CounsellingRequest"("leadNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CounsellingRequest_convertedStudentId_key" ON "CounsellingRequest"("convertedStudentId");

-- CreateIndex
CREATE INDEX "CounsellingRequest_stage_createdAt_idx" ON "CounsellingRequest"("stage", "createdAt");

-- CreateIndex
CREATE INDEX "CounsellingRequest_assignedCounselorId_idx" ON "CounsellingRequest"("assignedCounselorId");

-- CreateIndex
CREATE INDEX "CounsellingRequest_archivedAt_idx" ON "CounsellingRequest"("archivedAt");

-- CreateIndex
CREATE INDEX "CounsellingRequest_phone_idx" ON "CounsellingRequest"("phone");

-- CreateIndex
CREATE INDEX "CounsellingRequest_email_idx" ON "CounsellingRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherLead_sourceCounsellingRequestId_key" ON "TeacherLead"("sourceCounsellingRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherLead_sourceContactMessageId_key" ON "TeacherLead"("sourceContactMessageId");

-- AddForeignKey
ALTER TABLE "CounsellingRequest" ADD CONSTRAINT "CounsellingRequest_assignedCounselorId_fkey" FOREIGN KEY ("assignedCounselorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingRequest" ADD CONSTRAINT "CounsellingRequest_interestedPackageId_fkey" FOREIGN KEY ("interestedPackageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingRequest" ADD CONSTRAINT "CounsellingRequest_selectedPackageId_fkey" FOREIGN KEY ("selectedPackageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingRequest" ADD CONSTRAINT "CounsellingRequest_convertedStudentId_fkey" FOREIGN KEY ("convertedStudentId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadStageEvent" ADD CONSTRAINT "LeadStageEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "CounsellingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadStageEvent" ADD CONSTRAINT "LeadStageEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoClass" ADD CONSTRAINT "DemoClass_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CounsellingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoClass" ADD CONSTRAINT "DemoClass_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoClass" ADD CONSTRAINT "DemoClass_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoClass" ADD CONSTRAINT "DemoClass_bookedById_fkey" FOREIGN KEY ("bookedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoClass" ADD CONSTRAINT "DemoClass_rescheduledFromId_fkey" FOREIGN KEY ("rescheduledFromId") REFERENCES "DemoClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQuery" ADD CONSTRAINT "StudentQuery_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQuery" ADD CONSTRAINT "StudentQuery_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQuery" ADD CONSTRAINT "StudentQuery_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQuery" ADD CONSTRAINT "StudentQuery_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQueryEvent" ADD CONSTRAINT "StudentQueryEvent_queryId_fkey" FOREIGN KEY ("queryId") REFERENCES "StudentQuery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentQueryEvent" ADD CONSTRAINT "StudentQueryEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassFeedback" ADD CONSTRAINT "ClassFeedback_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassFeedback" ADD CONSTRAINT "ClassFeedback_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassFeedback" ADD CONSTRAINT "ClassFeedback_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorUnavailability" ADD CONSTRAINT "MentorUnavailability_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorUnavailability" ADD CONSTRAINT "MentorUnavailability_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherLead" ADD CONSTRAINT "TeacherLead_sourceCounsellingRequestId_fkey" FOREIGN KEY ("sourceCounsellingRequestId") REFERENCES "CounsellingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherLead" ADD CONSTRAINT "TeacherLead_sourceContactMessageId_fkey" FOREIGN KEY ("sourceContactMessageId") REFERENCES "ContactMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written: a teacher can't hold two live demos at the same instant
-- (mirrors the Booking partial unique indexes). Overlap with differing
-- durations is checked in lib/classes/conflicts.ts.
CREATE UNIQUE INDEX "DemoClass_mentor_active_slot_key"
  ON "DemoClass" ("mentorId", "scheduledAt")
  WHERE "status" = 'SCHEDULED';

-- Backfill: map the legacy LeadStatus onto the new funnel stage so existing
-- inquiries don't all read "New inquiry".
UPDATE "CounsellingRequest" SET "stage" = 'CONTACTED', "stageChangedAt" = "updatedAt" WHERE "status" = 'CONTACTED';
UPDATE "CounsellingRequest" SET "stage" = 'COUNSELLING', "stageChangedAt" = "updatedAt" WHERE "status" = 'SCHEDULED';
UPDATE "CounsellingRequest" r SET "stage" = 'CONVERTED', "stageChangedAt" = r."updatedAt"
  WHERE r."status" = 'CLOSED'
    AND EXISTS (SELECT 1 FROM "CounsellingRequestActivity" a WHERE a."requestId" = r."id" AND a."outcome" = 'CONVERTED');
UPDATE "CounsellingRequest" SET "stage" = 'LOST', "stageChangedAt" = "updatedAt",
       "lostReason" = COALESCE("lostReason", 'Closed before lead stages existed')
  WHERE "status" = 'CLOSED' AND "stage" = 'NEW_INQUIRY';
UPDATE "CounsellingRequest" SET "source" = 'book-counselling' WHERE "source" IS NULL;
