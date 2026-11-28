-- Phase 5 (docs/enhancement-audit-and-plan.md): counsellor-led class
-- scheduling. Adds the requirement link, who scheduled it, the reschedule
-- chain, and the meeting-token generation. Fully additive — no column is
-- dropped, altered, or back-filled.
-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'RESCHEDULED';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "meetingTokenVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "requirementId" TEXT,
ADD COLUMN     "rescheduleReason" TEXT,
ADD COLUMN     "rescheduledAt" TIMESTAMP(3),
ADD COLUMN     "rescheduledFromId" TEXT,
ADD COLUMN     "scheduledById" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Booking_rescheduledFromId_key" ON "Booking"("rescheduledFromId");

-- CreateIndex
CREATE INDEX "Booking_scheduledAt_status_idx" ON "Booking"("scheduledAt", "status");

-- CreateIndex
CREATE INDEX "Booking_requirementId_idx" ON "Booking"("requirementId");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "StudentSubjectRequirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_scheduledById_fkey" FOREIGN KEY ("scheduledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_rescheduledFromId_fkey" FOREIGN KEY ("rescheduledFromId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Student-side double-booking guard, mirroring the mentor index added in
-- 20260827110000_booking_active_slot_unique. Partial, because a cancelled or
-- rescheduled class must free its slot again — which is why this can't be
-- expressed as @@unique in schema.prisma. Verified against live data before
-- creating it: zero existing (studentId, scheduledAt) collisions among
-- PENDING/CONFIRMED rows. Overlap from mismatched durations is checked in the
-- service layer (lib/classes/scheduling.ts); this index only catches the
-- exact-instant race two concurrent requests could win together.
CREATE UNIQUE INDEX "Booking_student_active_slot_key"
  ON "Booking" ("studentId", "scheduledAt")
  WHERE "status" IN ('PENDING', 'CONFIRMED');
