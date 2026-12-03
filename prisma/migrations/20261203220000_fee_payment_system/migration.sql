-- Fee, payment, subscription & class-credit system (docs/fee-payment-system.md).
-- Additive only: new enums/tables/columns/indexes, four new PaymentStatus
-- values (not used within this migration), one default revenue-share row,
-- CHECK constraints on brand-new tables, and immutability triggers on the
-- new ledgers. No existing column is dropped, renamed or retyped.

-- CreateEnum
CREATE TYPE "FeeBillingCycle" AS ENUM ('SINGLE_CLASS', 'WEEKLY', 'MONTHLY', 'PREPAID');

-- CreateEnum
CREATE TYPE "PaymentRefundStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "WalletTransactionType" AS ENUM ('PACKAGE_PURCHASE', 'CLASS_COMPLETED', 'CLASS_NO_SHOW', 'ADMIN_CREDIT', 'ADMIN_DEBIT', 'REFUND_ADJUSTMENT', 'CREDIT_EXPIRY', 'CREDIT_REVERSAL', 'PACKAGE_TRANSFER');

-- CreateEnum
CREATE TYPE "TeacherEarningKind" AS ENUM ('CLASS_EARNING', 'REVERSAL', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "FeeReminderStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ReconciliationSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ReconciliationIssueStatus" AS ENUM ('OPEN', 'RESOLVED', 'IGNORED');

-- CreateEnum
CREATE TYPE "JobRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentStatus" ADD VALUE 'AUTHORIZED';
ALTER TYPE "PaymentStatus" ADD VALUE 'PARTIALLY_REFUNDED';
ALTER TYPE "PaymentStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "PaymentStatus" ADD VALUE 'EXPIRED';

-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "billingCycle" "FeeBillingCycle" NOT NULL DEFAULT 'PREPAID',
ADD COLUMN     "classDurationMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "discountBps" INTEGER,
ADD COLUMN     "gradeFrom" INTEGER,
ADD COLUMN     "gradeTo" INTEGER,
ADD COLUMN     "selfServe" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StudentPackage" ADD COLUMN     "basePriceMinor" INTEGER,
ADD COLUMN     "billingCycle" "FeeBillingCycle",
ADD COLUMN     "cycleDiscountMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discountRuleId" TEXT,
ADD COLUMN     "packageRevisionId" TEXT,
ADD COLUMN     "promoCode" TEXT,
ADD COLUMN     "promoDiscountMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "purchasedById" TEXT,
ADD COLUMN     "renewalOfId" TEXT,
ADD COLUMN     "taxMinor" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "authorizedAt" TIMESTAMP(3),
ADD COLUMN     "capturedAt" TIMESTAMP(3),
ADD COLUMN     "checkout" TEXT,
ADD COLUMN     "method" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "discountMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "sellerSnapshot" JSONB,
ADD COLUMN     "subtotalMinor" INTEGER,
ADD COLUMN     "taxBreakdown" JSONB,
ADD COLUMN     "taxMinor" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PackageRevision" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackageRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscountRule" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "percentBps" INTEGER,
    "flatMinor" INTEGER,
    "maxDiscountMinor" INTEGER,
    "minOrderMinor" INTEGER,
    "cycles" "FeeBillingCycle"[] DEFAULT ARRAY[]::"FeeBillingCycle"[],
    "packageIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "maxRedemptions" INTEGER,
    "redemptionCount" INTEGER NOT NULL DEFAULT 0,
    "stackable" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscountRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "fromStatus" "PaymentStatus",
    "toStatus" "PaymentStatus" NOT NULL,
    "source" TEXT NOT NULL,
    "providerEventId" TEXT,
    "note" TEXT,
    "data" JSONB,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "providerRefundId" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "status" "PaymentRefundStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "creditsReversed" INTEGER NOT NULL DEFAULT 0,
    "initiatedInApp" BOOLEAN NOT NULL DEFAULT true,
    "requestedById" TEXT,
    "processedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassWallet" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "creditsPurchased" INTEGER NOT NULL DEFAULT 0,
    "creditsConsumed" INTEGER NOT NULL DEFAULT 0,
    "creditsExpired" INTEGER NOT NULL DEFAULT 0,
    "creditsAdjusted" INTEGER NOT NULL DEFAULT 0,
    "available" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastTransactionAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentPackageId" TEXT,
    "type" "WalletTransactionType" NOT NULL,
    "credits" INTEGER NOT NULL,
    "balanceBefore" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "lotBalanceAfter" INTEGER NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueShareConfig" (
    "id" TEXT NOT NULL,
    "mentorId" TEXT,
    "teacherShareBps" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueShareConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherEarning" (
    "id" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "bookingId" TEXT,
    "studentPackageId" TEXT,
    "walletTransactionId" TEXT,
    "kind" "TeacherEarningKind" NOT NULL,
    "revenueMinor" INTEGER NOT NULL,
    "teacherShareBps" INTEGER NOT NULL,
    "teacherAmountMinor" INTEGER NOT NULL,
    "platformAmountMinor" INTEGER NOT NULL,
    "revenueShareConfigId" TEXT,
    "payoutId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherEarning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeReminder" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentPackageId" TEXT,
    "recipientUserId" TEXT NOT NULL,
    "status" "FeeReminderStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "subject" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeReminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReconciliationRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "summary" JSONB,
    "error" TEXT,
    "actorId" TEXT,

    CONSTRAINT "ReconciliationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReconciliationIssue" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "check" TEXT NOT NULL,
    "severity" "ReconciliationSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "resourceType" TEXT,
    "resourceId" TEXT,
    "details" JSONB,
    "status" "ReconciliationIssueStatus" NOT NULL DEFAULT 'OPEN',
    "lastRunId" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolutionNote" TEXT,

    CONSTRAINT "ReconciliationIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobRun" (
    "id" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "windowKey" TEXT NOT NULL,
    "status" "JobRunStatus" NOT NULL DEFAULT 'RUNNING',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "summary" JSONB,
    "error" TEXT,

    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PackageRevision_packageId_effectiveFrom_idx" ON "PackageRevision"("packageId", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "PackageRevision_packageId_version_key" ON "PackageRevision"("packageId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "DiscountRule_code_key" ON "DiscountRule"("code");

-- CreateIndex
CREATE INDEX "DiscountRule_isActive_idx" ON "DiscountRule"("isActive");

-- CreateIndex
CREATE INDEX "PaymentEvent_paymentId_createdAt_idx" ON "PaymentEvent"("paymentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRefund_providerRefundId_key" ON "PaymentRefund"("providerRefundId");

-- CreateIndex
CREATE INDEX "PaymentRefund_paymentId_idx" ON "PaymentRefund"("paymentId");

-- CreateIndex
CREATE INDEX "PaymentRefund_status_createdAt_idx" ON "PaymentRefund"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClassWallet_studentId_key" ON "ClassWallet"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletTransaction_idempotencyKey_key" ON "WalletTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WalletTransaction_studentId_createdAt_idx" ON "WalletTransaction"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "WalletTransaction_studentPackageId_createdAt_idx" ON "WalletTransaction"("studentPackageId", "createdAt");

-- CreateIndex
CREATE INDEX "WalletTransaction_referenceType_referenceId_idx" ON "WalletTransaction"("referenceType", "referenceId");

-- CreateIndex
CREATE INDEX "WalletTransaction_type_createdAt_idx" ON "WalletTransaction"("type", "createdAt");

-- CreateIndex
CREATE INDEX "RevenueShareConfig_mentorId_effectiveFrom_idx" ON "RevenueShareConfig"("mentorId", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherEarning_idempotencyKey_key" ON "TeacherEarning"("idempotencyKey");

-- CreateIndex
CREATE INDEX "TeacherEarning_mentorId_earnedAt_idx" ON "TeacherEarning"("mentorId", "earnedAt");

-- CreateIndex
CREATE INDEX "TeacherEarning_mentorId_payoutId_idx" ON "TeacherEarning"("mentorId", "payoutId");

-- CreateIndex
CREATE INDEX "TeacherEarning_bookingId_idx" ON "TeacherEarning"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "FeeReminder_dedupeKey_key" ON "FeeReminder"("dedupeKey");

-- CreateIndex
CREATE INDEX "FeeReminder_status_updatedAt_idx" ON "FeeReminder"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "FeeReminder_studentId_createdAt_idx" ON "FeeReminder"("studentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReconciliationIssue_fingerprint_key" ON "ReconciliationIssue"("fingerprint");

-- CreateIndex
CREATE INDEX "ReconciliationIssue_status_severity_idx" ON "ReconciliationIssue"("status", "severity");

-- CreateIndex
CREATE INDEX "JobRun_job_startedAt_idx" ON "JobRun"("job", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobRun_job_windowKey_key" ON "JobRun"("job", "windowKey");

-- CreateIndex
CREATE INDEX "Package_selfServe_isActive_idx" ON "Package"("selfServe", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPackage_renewalOfId_key" ON "StudentPackage"("renewalOfId");

-- CreateIndex
CREATE INDEX "Payment_providerOrderId_idx" ON "Payment"("providerOrderId");

-- AddForeignKey
ALTER TABLE "PackageRevision" ADD CONSTRAINT "PackageRevision_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPackage" ADD CONSTRAINT "StudentPackage_discountRuleId_fkey" FOREIGN KEY ("discountRuleId") REFERENCES "DiscountRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPackage" ADD CONSTRAINT "StudentPackage_packageRevisionId_fkey" FOREIGN KEY ("packageRevisionId") REFERENCES "PackageRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPackage" ADD CONSTRAINT "StudentPackage_renewalOfId_fkey" FOREIGN KEY ("renewalOfId") REFERENCES "StudentPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassWallet" ADD CONSTRAINT "ClassWallet_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "ClassWallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_studentPackageId_fkey" FOREIGN KEY ("studentPackageId") REFERENCES "StudentPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueShareConfig" ADD CONSTRAINT "RevenueShareConfig_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_studentPackageId_fkey" FOREIGN KEY ("studentPackageId") REFERENCES "StudentPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_walletTransactionId_fkey" FOREIGN KEY ("walletTransactionId") REFERENCES "WalletTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherEarning" ADD CONSTRAINT "TeacherEarning_revenueShareConfigId_fkey" FOREIGN KEY ("revenueShareConfigId") REFERENCES "RevenueShareConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeReminder" ADD CONSTRAINT "FeeReminder_studentPackageId_fkey" FOREIGN KEY ("studentPackageId") REFERENCES "StudentPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReconciliationIssue" ADD CONSTRAINT "ReconciliationIssue_lastRunId_fkey" FOREIGN KEY ("lastRunId") REFERENCES "ReconciliationRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Integrity guards on the new financial tables
-- ---------------------------------------------------------------------------

ALTER TABLE "WalletTransaction"
  ADD CONSTRAINT "WalletTransaction_balance_check" CHECK ("balanceAfter" = "balanceBefore" + "credits"),
  ADD CONSTRAINT "WalletTransaction_nonzero_check" CHECK ("credits" <> 0);

ALTER TABLE "TeacherEarning"
  ADD CONSTRAINT "TeacherEarning_split_check" CHECK ("teacherAmountMinor" + "platformAmountMinor" = "revenueMinor"),
  ADD CONSTRAINT "TeacherEarning_bps_check" CHECK ("teacherShareBps" BETWEEN 0 AND 10000);

ALTER TABLE "RevenueShareConfig"
  ADD CONSTRAINT "RevenueShareConfig_bps_check" CHECK ("teacherShareBps" BETWEEN 0 AND 10000);

ALTER TABLE "DiscountRule"
  ADD CONSTRAINT "DiscountRule_amount_check" CHECK (
    ("percentBps" IS NULL OR "percentBps" BETWEEN 0 AND 10000)
    AND ("flatMinor" IS NULL OR "flatMinor" >= 0)
    AND ("percentBps" IS NOT NULL OR "flatMinor" IS NOT NULL)
  );

ALTER TABLE "PaymentRefund"
  ADD CONSTRAINT "PaymentRefund_amount_check" CHECK ("amountMinor" > 0);

-- Append-only ledgers. Only link columns may change (a SET NULL when a
-- referenced row goes away, or TeacherEarning.payoutId when a payout is
-- raised). Amounts, types, keys and timestamps can never be rewritten.
CREATE OR REPLACE FUNCTION billing_wallet_tx_immutable() RETURNS trigger AS $$
BEGIN
  IF ROW(NEW."walletId", NEW."studentId", NEW."type", NEW."credits", NEW."balanceBefore", NEW."balanceAfter",
         NEW."lotBalanceAfter", NEW."referenceType", NEW."referenceId", NEW."idempotencyKey", NEW."reason",
         NEW."createdById", NEW."createdAt")
     IS DISTINCT FROM
     ROW(OLD."walletId", OLD."studentId", OLD."type", OLD."credits", OLD."balanceBefore", OLD."balanceAfter",
         OLD."lotBalanceAfter", OLD."referenceType", OLD."referenceId", OLD."idempotencyKey", OLD."reason",
         OLD."createdById", OLD."createdAt") THEN
    RAISE EXCEPTION 'WalletTransaction rows are immutable; post a compensating transaction instead';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "WalletTransaction_immutable"
  BEFORE UPDATE ON "WalletTransaction"
  FOR EACH ROW EXECUTE FUNCTION billing_wallet_tx_immutable();

CREATE OR REPLACE FUNCTION billing_teacher_earning_immutable() RETURNS trigger AS $$
BEGIN
  IF ROW(NEW."mentorId", NEW."bookingId", NEW."kind", NEW."revenueMinor", NEW."teacherShareBps",
         NEW."teacherAmountMinor", NEW."platformAmountMinor", NEW."idempotencyKey", NEW."earnedAt", NEW."createdAt")
     IS DISTINCT FROM
     ROW(OLD."mentorId", OLD."bookingId", OLD."kind", OLD."revenueMinor", OLD."teacherShareBps",
         OLD."teacherAmountMinor", OLD."platformAmountMinor", OLD."idempotencyKey", OLD."earnedAt", OLD."createdAt") THEN
    RAISE EXCEPTION 'TeacherEarning amounts are immutable; post a REVERSAL or ADJUSTMENT instead';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "TeacherEarning_immutable"
  BEFORE UPDATE ON "TeacherEarning"
  FOR EACH ROW EXECUTE FUNCTION billing_teacher_earning_immutable();

CREATE OR REPLACE FUNCTION billing_payment_event_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'PaymentEvent rows are append-only';
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "PaymentEvent_immutable"
  BEFORE UPDATE ON "PaymentEvent"
  FOR EACH ROW EXECUTE FUNCTION billing_payment_event_immutable();

-- ---------------------------------------------------------------------------
-- The platform-default revenue share: teacher 70%, platform 30%, effective
-- for all history. Changes are new rows with a later effectiveFrom.
-- ---------------------------------------------------------------------------
INSERT INTO "RevenueShareConfig" ("id", "mentorId", "teacherShareBps", "effectiveFrom", "reason", "createdAt")
VALUES ('rsc_default_70_30', NULL, 7000, TIMESTAMP '2000-01-01 00:00:00', 'Default 70:30 teacher/platform split', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
