-- Phase 8 (docs/enhancement-audit-and-plan.md): daily timetables, planned
-- topics per class, the teacher's post-class report, and homework. Fully
-- additive: every new Booking column is nullable, nothing is dropped,
-- altered in place or back-filled.

-- CreateEnum
CREATE TYPE "ClassAttendanceMark" AS ENUM ('PRESENT', 'LATE', 'ABSENT');

-- CreateEnum
CREATE TYPE "HomeworkStatus" AS ENUM ('ASSIGNED', 'SUBMITTED', 'REVIEWED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'HOMEWORK_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE 'HOMEWORK_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'HOMEWORK_REVIEWED';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "plannedTopic" TEXT,
ADD COLUMN     "seriesId" TEXT,
ADD COLUMN     "topicAssignedAt" TIMESTAMP(3),
ADD COLUMN     "topicAssignedById" TEXT,
ADD COLUMN     "topicId" TEXT;

-- CreateTable
CREATE TABLE "ClassReport" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "attendance" "ClassAttendanceMark" NOT NULL,
    "topicsCovered" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "summary" TEXT,
    "understanding" INTEGER,
    "participation" INTEGER,
    "strengths" TEXT,
    "improvements" TEXT,
    "remarks" TEXT,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Homework" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "dueAt" TIMESTAMP(3),
    "status" "HomeworkStatus" NOT NULL DEFAULT 'ASSIGNED',
    "submissionNote" TEXT,
    "submittedAt" TIMESTAMP(3),
    "feedback" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Homework_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClassReport_bookingId_key" ON "ClassReport"("bookingId");

-- CreateIndex
CREATE INDEX "ClassReport_submittedAt_idx" ON "ClassReport"("submittedAt");

-- CreateIndex
CREATE INDEX "Homework_bookingId_idx" ON "Homework"("bookingId");

-- CreateIndex
CREATE INDEX "Homework_status_dueAt_idx" ON "Homework"("status", "dueAt");

-- CreateIndex
CREATE INDEX "Booking_seriesId_idx" ON "Booking"("seriesId");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_topicAssignedById_fkey" FOREIGN KEY ("topicAssignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassReport" ADD CONSTRAINT "ClassReport_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassReport" ADD CONSTRAINT "ClassReport_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
┌─────────────────────────────────────────────────────────┐
│  Update available 7.10.0 -> 8.0.0-rc.36                 │
│                                                         │
│  This is a major update - please follow the guide at    │
│  https://pris.ly/d/major-version-upgrade                │
│                                                         │
│  Run the following to update                            │
│    npm i --save-dev prisma@latest                       │
│    npm i @prisma/client@latest                          │
└─────────────────────────────────────────────────────────┘

