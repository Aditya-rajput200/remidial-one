-- Business analytics, finance & profitability (2026-12-03).
-- docs/business-finance-analytics.md. Hand-checked output of
-- `prisma migrate diff` restricted to this feature's objects, plus idempotent
-- permission grants and default categories / departments.
--
-- ADDITIVE ONLY: new enums, new tables, new indexes and foreign keys. No
-- existing table or column is altered or dropped.
--
-- ORDER: apply AFTER 20261203220000_fee_payment_system (the finance engine
-- reads its StudentPackage discount/tax columns, TeacherEarning,
-- PaymentRefund and JobRun tables).
-- CreateEnum
CREATE TYPE "FinanceEmployeeStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'EXITED');

-- CreateEnum
CREATE TYPE "FinanceSalaryType" AS ENUM ('MONTHLY_FIXED', 'HOURLY', 'CONTRACT', 'COMMISSION_ONLY');

-- CreateEnum
CREATE TYPE "FinanceSalaryStatus" AS ENUM ('DUE', 'PARTIALLY_PAID', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "FinanceExpensePaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID');

-- CreateEnum
CREATE TYPE "FinanceCostBehaviour" AS ENUM ('FIXED', 'VARIABLE');

-- CreateEnum
CREATE TYPE "FinanceRecurrence" AS ENUM ('NONE', 'MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "FinanceExpenseStatus" AS ENUM ('POSTED', 'VOID');

-- CreateEnum
CREATE TYPE "FinanceBudgetGroup" AS ENUM ('MARKETING', 'SALARIES', 'HOSTING_SOFTWARE', 'OPERATIONS', 'SALES', 'COUNSELLING', 'OTHER');

-- CreateEnum
CREATE TYPE "MarketingChannel" AS ENUM ('META_ADS', 'GOOGLE_ADS', 'INSTAGRAM_ORGANIC', 'FACEBOOK_ORGANIC', 'SEO', 'WEBSITE', 'YOUTUBE', 'INFLUENCER', 'REFERRAL', 'WHATSAPP', 'OFFLINE', 'OTHER');

-- CreateEnum
CREATE TYPE "MarketingCampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MarketingDataSource" AS ENUM ('MANUAL', 'IMPORT', 'API');

-- CreateEnum
CREATE TYPE "TeacherPayoutStatus" AS ENUM ('PENDING', 'APPROVED', 'PROCESSING', 'PAID', 'FAILED', 'ON_HOLD');

-- CreateEnum
CREATE TYPE "FinancialPeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "FinanceDepartment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "employeeNumber" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "departmentId" TEXT,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "joiningDate" DATE NOT NULL,
    "exitDate" DATE,
    "status" "FinanceEmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "salaryType" "FinanceSalaryType" NOT NULL DEFAULT 'MONTHLY_FIXED',
    "baseSalaryMinor" INTEGER,
    "variableSalaryMinor" INTEGER,
    "incentiveNote" TEXT,
    "payrollFrequency" TEXT NOT NULL DEFAULT 'MONTHLY',
    "notes" TEXT,
    "userId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryRecord" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "payrollMonth" TEXT NOT NULL,
    "baseMinor" INTEGER NOT NULL,
    "proratedDays" INTEGER,
    "daysInMonth" INTEGER,
    "incentiveMinor" INTEGER NOT NULL DEFAULT 0,
    "deductionMinor" INTEGER NOT NULL DEFAULT 0,
    "payableMinor" INTEGER NOT NULL,
    "paidMinor" INTEGER NOT NULL DEFAULT 0,
    "status" "FinanceSalaryStatus" NOT NULL DEFAULT 'DUE',
    "paymentDate" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "paymentReference" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "systemKey" TEXT,
    "budgetGroup" "FinanceBudgetGroup" NOT NULL DEFAULT 'OTHER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessExpense" (
    "id" TEXT NOT NULL,
    "expenseNumber" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "departmentId" TEXT,
    "campaignId" TEXT,
    "vendor" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "taxMinor" INTEGER NOT NULL DEFAULT 0,
    "expenseDate" DATE NOT NULL,
    "dueDate" DATE,
    "paidDate" DATE,
    "paidMinor" INTEGER NOT NULL DEFAULT 0,
    "paymentMethod" TEXT,
    "paymentStatus" "FinanceExpensePaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "costBehaviour" "FinanceCostBehaviour" NOT NULL DEFAULT 'VARIABLE',
    "recurrence" "FinanceRecurrence" NOT NULL DEFAULT 'NONE',
    "recurrenceEndsAt" DATE,
    "recurringTemplateId" TEXT,
    "recurrencePeriod" TEXT,
    "isPlanned" BOOLEAN NOT NULL DEFAULT false,
    "status" "FinanceExpenseStatus" NOT NULL DEFAULT 'POSTED',
    "voidReason" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "attachmentUrl" TEXT,
    "description" TEXT,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "MarketingChannel" NOT NULL,
    "objective" TEXT,
    "utmCampaign" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "budgetMinor" INTEGER,
    "status" "MarketingCampaignStatus" NOT NULL DEFAULT 'ACTIVE',
    "attributionWindowDays" INTEGER NOT NULL DEFAULT 90,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaignMetric" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "metricDate" DATE NOT NULL,
    "impressions" INTEGER,
    "clicks" INTEGER,
    "leads" INTEGER,
    "qualifiedLeads" INTEGER,
    "demosBooked" INTEGER,
    "demosCompleted" INTEGER,
    "payingCustomers" INTEGER,
    "attributedRevenueMinor" INTEGER,
    "dataSource" "MarketingDataSource" NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampaignMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadAttribution" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "campaignId" TEXT,
    "firstTouchSource" TEXT,
    "firstLandingPage" TEXT,
    "lastTouchSource" TEXT,
    "conversionPage" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmContent" TEXT,
    "utmTerm" TEXT,
    "attributedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadAttribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherPayout" (
    "id" TEXT NOT NULL,
    "payoutNumber" SERIAL NOT NULL,
    "mentorId" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "accruedMinor" INTEGER NOT NULL,
    "adjustmentMinor" INTEGER NOT NULL DEFAULT 0,
    "amountMinor" INTEGER NOT NULL,
    "status" "TeacherPayoutStatus" NOT NULL DEFAULT 'PENDING',
    "method" TEXT,
    "reference" TEXT,
    "scheduledFor" DATE,
    "paidAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherPayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceBudget" (
    "id" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "group" "FinanceBudgetGroup" NOT NULL,
    "plannedMinor" INTEGER NOT NULL,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialPeriod" (
    "id" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "status" "FinancialPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "checklist" JSONB,
    "firstSnapshot" JSONB,
    "lastSnapshot" JSONB,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "closeCount" INTEGER NOT NULL DEFAULT 0,
    "lastReopenedAt" TIMESTAMP(3),
    "lastReopenedById" TEXT,
    "lastReopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceDepartment_name_key" ON "FinanceDepartment"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeNumber_key" ON "Employee"("employeeNumber");

-- CreateIndex
CREATE INDEX "Employee_status_idx" ON "Employee"("status");

-- CreateIndex
CREATE INDEX "Employee_departmentId_idx" ON "Employee"("departmentId");

-- CreateIndex
CREATE INDEX "SalaryRecord_payrollMonth_status_idx" ON "SalaryRecord"("payrollMonth", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryRecord_employeeId_payrollMonth_key" ON "SalaryRecord"("employeeId", "payrollMonth");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_name_key" ON "ExpenseCategory"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_systemKey_key" ON "ExpenseCategory"("systemKey");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessExpense_expenseNumber_key" ON "BusinessExpense"("expenseNumber");

-- CreateIndex
CREATE INDEX "BusinessExpense_expenseDate_status_idx" ON "BusinessExpense"("expenseDate", "status");

-- CreateIndex
CREATE INDEX "BusinessExpense_categoryId_idx" ON "BusinessExpense"("categoryId");

-- CreateIndex
CREATE INDEX "BusinessExpense_campaignId_idx" ON "BusinessExpense"("campaignId");

-- CreateIndex
CREATE INDEX "BusinessExpense_recurrence_status_idx" ON "BusinessExpense"("recurrence", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessExpense_recurringTemplateId_recurrencePeriod_key" ON "BusinessExpense"("recurringTemplateId", "recurrencePeriod");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCampaign_utmCampaign_key" ON "MarketingCampaign"("utmCampaign");

-- CreateIndex
CREATE INDEX "MarketingCampaign_channel_idx" ON "MarketingCampaign"("channel");

-- CreateIndex
CREATE INDEX "MarketingCampaign_status_startDate_idx" ON "MarketingCampaign"("status", "startDate");

-- CreateIndex
CREATE INDEX "MarketingCampaignMetric_metricDate_idx" ON "MarketingCampaignMetric"("metricDate");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCampaignMetric_campaignId_metricDate_dataSource_key" ON "MarketingCampaignMetric"("campaignId", "metricDate", "dataSource");

-- CreateIndex
CREATE UNIQUE INDEX "LeadAttribution_leadId_key" ON "LeadAttribution"("leadId");

-- CreateIndex
CREATE INDEX "LeadAttribution_campaignId_idx" ON "LeadAttribution"("campaignId");

-- CreateIndex
CREATE INDEX "LeadAttribution_utmCampaign_idx" ON "LeadAttribution"("utmCampaign");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherPayout_payoutNumber_key" ON "TeacherPayout"("payoutNumber");

-- CreateIndex
CREATE INDEX "TeacherPayout_status_idx" ON "TeacherPayout"("status");

-- CreateIndex
CREATE INDEX "TeacherPayout_periodMonth_idx" ON "TeacherPayout"("periodMonth");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherPayout_mentorId_periodMonth_key" ON "TeacherPayout"("mentorId", "periodMonth");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceBudget_periodMonth_group_key" ON "FinanceBudget"("periodMonth", "group");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialPeriod_periodMonth_key" ON "FinancialPeriod"("periodMonth");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "FinanceDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRecord" ADD CONSTRAINT "SalaryRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessExpense" ADD CONSTRAINT "BusinessExpense_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessExpense" ADD CONSTRAINT "BusinessExpense_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "FinanceDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessExpense" ADD CONSTRAINT "BusinessExpense_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessExpense" ADD CONSTRAINT "BusinessExpense_recurringTemplateId_fkey" FOREIGN KEY ("recurringTemplateId") REFERENCES "BusinessExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCampaignMetric" ADD CONSTRAINT "MarketingCampaignMetric_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAttribution" ADD CONSTRAINT "LeadAttribution_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CounsellingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAttribution" ADD CONSTRAINT "LeadAttribution_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherPayout" ADD CONSTRAINT "TeacherPayout_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permissions (lib/auth/permissions.ts). Inserted here rather than via
-- prisma/seed.ts, whose role step resets grants. Idempotent.
INSERT INTO "Permission" ("id", "key", "description", "createdAt") VALUES
  ('perm_finance_read', 'finance.read', 'View business analytics, revenue, expenses, profitability and finance reports (no salary detail)', CURRENT_TIMESTAMP),
  ('perm_finance_manage', 'finance.manage', 'Record and edit expenses, budgets, departments and finance settings (profit target, policies)', CURRENT_TIMESTAMP),
  ('perm_finance_close', 'finance.close', 'Close and reopen a financial month (period lock)', CURRENT_TIMESTAMP),
  ('perm_payroll_read', 'payroll.read', 'View employee salary records and payroll', CURRENT_TIMESTAMP),
  ('perm_payroll_manage', 'payroll.manage', 'Add employees, generate payroll and record salary payments', CURRENT_TIMESTAMP),
  ('perm_payouts_manage', 'payouts.manage', 'Create, approve and mark teacher payouts as paid', CURRENT_TIMESTAMP),
  ('perm_marketing_read', 'marketing.read', 'View marketing campaigns, spend, attribution, CAC and ROI', CURRENT_TIMESTAMP),
  ('perm_marketing_manage', 'marketing.manage', 'Create campaigns, enter campaign metrics and attribute leads to campaigns', CURRENT_TIMESTAMP),
  ('perm_reports_export', 'reports.export', 'Download finance reports (CSV, Excel, PDF)', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- SUPER_ADMIN: every finance key. FINANCE_MANAGER: all but finance.close
-- (closing/reopening a month is granted per user). ADMIN: none by default.
INSERT INTO "RolePermission" ("id", "role", "permissionId")
SELECT 'rp_' || replace(p."key", '.', '_') || '_super_admin', 'SUPER_ADMIN'::"Role", p."id"
FROM "Permission" p
WHERE p."key" IN ('finance.read', 'finance.manage', 'finance.close', 'payroll.read', 'payroll.manage', 'payouts.manage', 'marketing.read', 'marketing.manage', 'reports.export')
ON CONFLICT ("role", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("id", "role", "permissionId")
SELECT 'rp_' || replace(p."key", '.', '_') || '_finance_manager', 'FINANCE_MANAGER'::"Role", p."id"
FROM "Permission" p
WHERE p."key" IN ('finance.read', 'finance.manage', 'payroll.read', 'payroll.manage', 'payouts.manage', 'marketing.read', 'marketing.manage', 'reports.export')
ON CONFLICT ("role", "permissionId") DO NOTHING;

-- Default expense categories (lib/finance/expenses.ts DEFAULT_CATEGORIES).
-- systemKey marks the ones the profit engine treats specially. Idempotent.
INSERT INTO "ExpenseCategory" ("id", "name", "systemKey", "budgetGroup", "isActive", "createdAt", "updatedAt") VALUES
  ('expcat_employee_salaries', 'Employee salaries', 'SALARIES', 'SALARIES'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_marketing_and_advertisements', 'Marketing and advertisements', 'MARKETING', 'MARKETING'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_payment_gateway_charges', 'Payment gateway charges', 'GATEWAY', 'OTHER'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_hosting_and_cloud_infrastructure', 'Hosting and cloud infrastructure', NULL, 'HOSTING_SOFTWARE'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_software_subscriptions', 'Software subscriptions', NULL, 'HOSTING_SOFTWARE'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_domain_and_email_services', 'Domain and email services', NULL, 'HOSTING_SOFTWARE'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_office_rent', 'Office rent', NULL, 'OPERATIONS'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_internet_and_utilities', 'Internet and utilities', NULL, 'OPERATIONS'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_sales_expenses', 'Sales expenses', NULL, 'SALES'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_counselling_expenses', 'Counselling expenses', NULL, 'COUNSELLING'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_operations', 'Operations', NULL, 'OPERATIONS'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_customer_support', 'Customer support', NULL, 'OPERATIONS'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_travel', 'Travel', NULL, 'OTHER'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_professional_services', 'Professional services', NULL, 'OTHER'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('expcat_other_expenses', 'Other expenses', NULL, 'OTHER'::"FinanceBudgetGroup", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

-- Default departments. Idempotent.
INSERT INTO "FinanceDepartment" ("id", "name", "isActive", "createdAt", "updatedAt") VALUES
  ('dept_management', 'Management', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_academics', 'Academics', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_counselling', 'Counselling', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_sales', 'Sales', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_marketing', 'Marketing', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_operations', 'Operations', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_technology', 'Technology', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept_support', 'Support', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
