-- Enrollment, paid demos and teacher IDs (2026-12-03).
-- Additive only. Generated with `prisma migrate diff` against the schema as it
-- stood after 20261203150000_learning_plans, then hand-edited where marked.
-- Nothing existing is dropped or rewritten; the one relaxed constraint is
-- Payment.studentPackageId (now nullable, replaced by a CHECK that exactly one
-- of studentPackageId / demoBookingId is set).

-- =============================================================================
-- 1. Teacher IDs (hand-written)
-- =============================================================================

-- 'T' + n padded to 3 digits; grows past 999 instead of truncating (T1000).
CREATE OR REPLACE FUNCTION teacher_code_format(prefix text, n bigint) RETURNS text
LANGUAGE sql IMMUTABLE AS $fn$
  SELECT prefix || CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END
$fn$;

-- --- Teacher Lead ID: T001, T002, … --------------------------------------
CREATE SEQUENCE IF NOT EXISTS "teacher_lead_code_seq" START 1;

CREATE OR REPLACE FUNCTION next_teacher_lead_code() RETURNS text
LANGUAGE sql VOLATILE AS $fn$ SELECT teacher_code_format('T', nextval('teacher_lead_code_seq')) $fn$;

ALTER TABLE "TeacherLead" ADD COLUMN "leadCode" TEXT;

-- Existing leads, oldest first.
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "createdAt", "id") AS rn FROM "TeacherLead"
)
UPDATE "TeacherLead" t SET "leadCode" = teacher_code_format('T', o.rn) FROM ordered o WHERE o."id" = t."id";

SELECT setval('teacher_lead_code_seq', GREATEST((SELECT count(*) FROM "TeacherLead"), 1), (SELECT count(*) FROM "TeacherLead") > 0);

ALTER TABLE "TeacherLead" ALTER COLUMN "leadCode" SET DEFAULT next_teacher_lead_code();
ALTER TABLE "TeacherLead" ALTER COLUMN "leadCode" SET NOT NULL;
CREATE UNIQUE INDEX "TeacherLead_leadCode_key" ON "TeacherLead"("leadCode");

-- Generated IDs can't be edited by any code path.
CREATE OR REPLACE FUNCTION teacher_lead_code_guard() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF NEW."leadCode" IS DISTINCT FROM OLD."leadCode" THEN
    RAISE EXCEPTION 'TeacherLead.leadCode is generated and cannot be changed';
  END IF;
  RETURN NEW;
END
$fn$;

CREATE TRIGGER "TeacherLead_leadCode_guard"
  BEFORE UPDATE OF "leadCode" ON "TeacherLead"
  FOR EACH ROW EXECUTE FUNCTION teacher_lead_code_guard();

-- --- Teacher Master ID: M001, M002, … -------------------------------------
CREATE SEQUENCE IF NOT EXISTS "teacher_master_code_seq" START 1;

ALTER TABLE "MentorProfile" ADD COLUMN "expectedMonthlyEarnings" INTEGER,
ADD COLUMN "teacherCode" TEXT;

-- Teachers already onboarded, in the order they were onboarded. Applicants
-- still in the pipeline (and rejected ones) get no Master ID.
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY COALESCE("onboardedAt", "reviewedAt", "createdAt"), "id") AS rn
    FROM "MentorProfile"
   WHERE "status" IN ('ACTIVE', 'VERIFIED', 'SUSPENDED')
)
UPDATE "MentorProfile" m SET "teacherCode" = teacher_code_format('M', o.rn) FROM ordered o WHERE o."id" = m."id";

SELECT setval(
  'teacher_master_code_seq',
  GREATEST((SELECT count(*) FROM "MentorProfile" WHERE "teacherCode" IS NOT NULL), 1),
  (SELECT count(*) FROM "MentorProfile" WHERE "teacherCode" IS NOT NULL) > 0
);

CREATE UNIQUE INDEX "MentorProfile_teacherCode_key" ON "MentorProfile"("teacherCode");

-- Assigned on the first move to ACTIVE/VERIFIED, by whichever path does it
-- (super-admin verification, the legacy approve action, the CRM webhook).
-- nextval is atomic and never rolls back, so concurrent approvals can't
-- collide and a rejected or deleted teacher's number is never reused.
CREATE OR REPLACE FUNCTION mentor_teacher_code_assign() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."teacherCode" IS NOT NULL
     AND NEW."teacherCode" IS DISTINCT FROM OLD."teacherCode" THEN
    RAISE EXCEPTION 'MentorProfile.teacherCode is generated and cannot be changed';
  END IF;
  IF NEW."teacherCode" IS NULL AND NEW."status" IN ('ACTIVE', 'VERIFIED') THEN
    NEW."teacherCode" := teacher_code_format('M', nextval('teacher_master_code_seq'));
  END IF;
  RETURN NEW;
END
$fn$;

CREATE TRIGGER "MentorProfile_teacherCode_assign"
  BEFORE INSERT OR UPDATE ON "MentorProfile"
  FOR EACH ROW EXECUTE FUNCTION mentor_teacher_code_assign();

-- =============================================================================
-- 2. Enums (generated)
-- =============================================================================

CREATE TYPE "DemoBookingStatus" AS ENUM ('PAYMENT_PENDING', 'AWAITING_COUNSELLOR', 'SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

CREATE TYPE "DemoPricingTier" AS ENUM ('INITIAL', 'INCLUDED', 'ADDITIONAL');

-- Placed before DEMO_BOOKED so the database order matches the funnel order.
ALTER TYPE "LeadStage" ADD VALUE IF NOT EXISTS 'DEMO_PAYMENT_PENDING' BEFORE 'DEMO_BOOKED';
ALTER TYPE "LeadStage" ADD VALUE IF NOT EXISTS 'DEMO_PAID' BEFORE 'DEMO_BOOKED';

ALTER TYPE "TeacherDocumentType" ADD VALUE IF NOT EXISTS 'RESUME' BEFORE 'OTHER';

-- =============================================================================
-- 3. Lead enrollment fields (generated)
-- =============================================================================

ALTER TABLE "CounsellingRequest" ADD COLUMN     "academicPerformance" TEXT,
ADD COLUMN     "classGroup" TEXT,
ADD COLUMN     "classesPerWeek" INTEGER,
ADD COLUMN     "enrollmentSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "learningChallenges" TEXT,
ADD COLUMN     "preferredDays" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "preferredTimeBands" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "selectedPlan" JSONB,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "studentDob" TIMESTAMP(3);

-- =============================================================================
-- 4. Demo bookings (generated)
-- =============================================================================

CREATE TABLE "DemoBooking" (
    "id" TEXT NOT NULL,
    "bookingNumber" SERIAL NOT NULL,
    "leadId" TEXT NOT NULL,
    "tier" "DemoPricingTier" NOT NULL,
    "feeMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "pricingSnapshot" JSONB NOT NULL,
    "status" "DemoBookingStatus" NOT NULL DEFAULT 'PAYMENT_PENDING',
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredNote" TEXT,
    "source" TEXT,
    "accessTokenHash" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "assignedCounselorId" TEXT,
    "demoClassId" TEXT,
    "internalNotes" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoBooking_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DemoBooking_bookingNumber_key" ON "DemoBooking"("bookingNumber");
CREATE UNIQUE INDEX "DemoBooking_accessTokenHash_key" ON "DemoBooking"("accessTokenHash");
CREATE UNIQUE INDEX "DemoBooking_demoClassId_key" ON "DemoBooking"("demoClassId");
CREATE INDEX "DemoBooking_leadId_status_idx" ON "DemoBooking"("leadId", "status");
CREATE INDEX "DemoBooking_status_createdAt_idx" ON "DemoBooking"("status", "createdAt");
CREATE INDEX "DemoBooking_assignedCounselorId_idx" ON "DemoBooking"("assignedCounselorId");

ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CounsellingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_assignedCounselorId_fkey" FOREIGN KEY ("assignedCounselorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_demoClassId_fkey" FOREIGN KEY ("demoClassId") REFERENCES "DemoClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand-written: money is never negative.
ALTER TABLE "DemoBooking" ADD CONSTRAINT "DemoBooking_fee_check" CHECK ("feeMinor" >= 0);

-- =============================================================================
-- 5. Payments for demo bookings (generated + hand-written)
-- =============================================================================

ALTER TABLE "Payment" ADD COLUMN     "demoBookingId" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "refundedMinor" INTEGER,
ALTER COLUMN "studentPackageId" DROP NOT NULL;

CREATE INDEX "Payment_demoBookingId_status_idx" ON "Payment"("demoBookingId", "status");

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_demoBookingId_fkey" FOREIGN KEY ("demoBookingId") REFERENCES "DemoBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: every payment is for exactly one thing. All existing rows
-- have studentPackageId set (it was NOT NULL), so this validates cleanly.
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_purpose_check"
  CHECK (num_nonnulls("studentPackageId", "demoBookingId") = 1);

-- Hand-written: at most one open (payable) payment per demo booking, so a
-- double-click or a retry race can't leave two live payment links.
CREATE UNIQUE INDEX "Payment_demoBooking_open_key" ON "Payment"("demoBookingId")
  WHERE "demoBookingId" IS NOT NULL AND "status" IN ('CREATED', 'PENDING');
