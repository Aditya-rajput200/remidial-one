-- CreateEnum (some environments may have these enums from an earlier manual
-- schema setup; skip only the duplicate-object case so the migration can resume.)
DO $$ BEGIN CREATE TYPE "CommTemplateStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmailPurpose" AS ENUM ('MARKETING', 'SERVICE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CommAudience" AS ENUM ('LEADS', 'STUDENTS', 'TEACHERS', 'ONBOARDED_TEACHERS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "WhatsAppTemplateCategory" AS ENUM ('MARKETING', 'UTILITY', 'AUTHENTICATION'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "WhatsAppApprovalStatus" AS ENUM ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DISABLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmailCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PROCESSING', 'COMPLETED', 'PAUSED', 'FAILED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CampaignSendMode" AS ENUM ('IMMEDIATE', 'SCHEDULED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CampaignRecipientStatus" AS ENUM ('INCLUDED', 'EXCLUDED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmailMessageStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'BOUNCED', 'COMPLAINED', 'FAILED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmailSuppressionReason" AS ENUM ('UNSUBSCRIBED', 'HARD_BOUNCE', 'COMPLAINT', 'MANUAL', 'INVALID'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EmailSuppressionScope" AS ENUM ('MARKETING', 'ALL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomationStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomationTrigger" AS ENUM ('CONTACT_CREATED', 'STATUS_CHANGED', 'DEMO_BOOKED', 'STUDENT_ENROLLED', 'TEACHER_REGISTERED', 'TEACHER_ONBOARDED', 'PAYMENT_PENDING', 'PACKAGE_RENEWAL_APPROACHING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomationStepType" AS ENUM ('SEND_EMAIL', 'WAIT', 'CONDITION'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomationExecutionStatus" AS ENUM ('RUNNING', 'WAITING', 'COMPLETED', 'FAILED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateTable
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "purpose" "EmailPurpose" NOT NULL DEFAULT 'MARKETING',
    "subject" TEXT NOT NULL,
    "previewText" TEXT,
    "header" TEXT,
    "bodyHtml" TEXT NOT NULL,
    "footer" TEXT,
    "ctaLabel" TEXT,
    "ctaUrl" TEXT,
    "senderName" TEXT,
    "replyTo" TEXT,
    "variables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "CommTemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "WhatsAppTemplateCategory" NOT NULL DEFAULT 'UTILITY',
    "language" TEXT NOT NULL DEFAULT 'en',
    "tag" TEXT,
    "headerType" TEXT NOT NULL DEFAULT 'NONE',
    "headerText" TEXT,
    "headerMediaUrl" TEXT,
    "body" TEXT NOT NULL,
    "footer" TEXT,
    "buttons" JSONB,
    "variables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "variableExamples" JSONB,
    "status" "CommTemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "metaTemplateId" TEXT,
    "metaStatus" "WhatsAppApprovalStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
    "metaRejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "audience" "CommAudience" NOT NULL,
    "audienceConfig" JSONB NOT NULL,
    "templateId" TEXT,
    "content" JSONB NOT NULL,
    "purpose" "EmailPurpose" NOT NULL DEFAULT 'MARKETING',
    "fromName" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "replyTo" TEXT,
    "sendMode" "CampaignSendMode" NOT NULL DEFAULT 'IMMEDIATE',
    "scheduledAt" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "status" "EmailCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "totalRecipients" INTEGER NOT NULL DEFAULT 0,
    "eligibleCount" INTEGER NOT NULL DEFAULT 0,
    "excludedCount" INTEGER NOT NULL DEFAULT 0,
    "launchedAt" TIMESTAMP(3),
    "launchedById" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "duplicatedFromId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactType" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "status" "CampaignRecipientStatus" NOT NULL,
    "exclusionReason" TEXT,
    "missingVariables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailMessageLog" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "campaignId" TEXT,
    "automationId" TEXT,
    "automationExecutionId" TEXT,
    "automationStepKey" TEXT,
    "templateId" TEXT,
    "audience" "CommAudience",
    "contactType" TEXT,
    "contactId" TEXT,
    "purpose" "EmailPurpose" NOT NULL DEFAULT 'MARKETING',
    "toEmail" TEXT NOT NULL,
    "toName" TEXT,
    "fromName" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "replyTo" TEXT,
    "subject" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "status" "EmailMessageStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "providerMessageId" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "clickedAt" TIMESTAMP(3),
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "bouncedAt" TIMESTAMP(3),
    "complainedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailMessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignEvent" (
    "id" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "messageId" TEXT,
    "campaignId" TEXT,
    "automationId" TEXT,
    "email" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationPreference" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "marketingConsent" BOOLEAN,
    "consentSource" TEXT,
    "consentAt" TIMESTAMP(3),
    "whatsappConsent" BOOLEAN,
    "whatsappConsentAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunicationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailUnsubscribe" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "scope" "EmailSuppressionScope" NOT NULL DEFAULT 'MARKETING',
    "reason" "EmailSuppressionReason" NOT NULL,
    "source" TEXT NOT NULL,
    "campaignId" TEXT,
    "messageId" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailUnsubscribe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAutomation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "audience" "CommAudience" NOT NULL,
    "trigger" "AutomationTrigger" NOT NULL,
    "triggerConfig" JSONB,
    "entryFilter" JSONB,
    "purpose" "EmailPurpose" NOT NULL DEFAULT 'MARKETING',
    "fromName" TEXT,
    "replyTo" TEXT,
    "status" "AutomationStatus" NOT NULL DEFAULT 'DRAFT',
    "entryStepKey" TEXT,
    "cursorAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailAutomation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationStep" (
    "id" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" "AutomationStepType" NOT NULL,
    "templateId" TEXT,
    "waitMinutes" INTEGER,
    "condition" JSONB,
    "nextKey" TEXT,
    "trueKey" TEXT,
    "falseKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecution" (
    "id" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "contactType" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "email" TEXT,
    "eventKey" TEXT NOT NULL,
    "status" "AutomationExecutionStatus" NOT NULL DEFAULT 'RUNNING',
    "currentStepKey" TEXT,
    "nextRunAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "log" JSONB NOT NULL DEFAULT '[]',
    "lastError" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationExecution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailTemplate_status_category_idx" ON "EmailTemplate"("status", "category");

-- CreateIndex
CREATE INDEX "EmailTemplate_updatedAt_idx" ON "EmailTemplate"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppTemplate_metaTemplateId_key" ON "WhatsAppTemplate"("metaTemplateId");

-- CreateIndex
CREATE INDEX "WhatsAppTemplate_status_metaStatus_idx" ON "WhatsAppTemplate"("status", "metaStatus");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppTemplate_name_language_key" ON "WhatsAppTemplate"("name", "language");

-- CreateIndex
CREATE INDEX "EmailCampaign_status_scheduledAt_idx" ON "EmailCampaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "EmailCampaign_audience_createdAt_idx" ON "EmailCampaign"("audience", "createdAt");

-- CreateIndex
CREATE INDEX "EmailCampaign_createdAt_idx" ON "EmailCampaign"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRecipient_messageId_key" ON "CampaignRecipient"("messageId");

-- CreateIndex
CREATE INDEX "CampaignRecipient_campaignId_status_idx" ON "CampaignRecipient"("campaignId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRecipient_campaignId_contactType_contactId_key" ON "CampaignRecipient"("campaignId", "contactType", "contactId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailMessageLog_idempotencyKey_key" ON "EmailMessageLog"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailMessageLog_providerMessageId_key" ON "EmailMessageLog"("providerMessageId");

-- CreateIndex
CREATE INDEX "EmailMessageLog_status_nextAttemptAt_idx" ON "EmailMessageLog"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "EmailMessageLog_campaignId_status_idx" ON "EmailMessageLog"("campaignId", "status");

-- CreateIndex
CREATE INDEX "EmailMessageLog_automationId_createdAt_idx" ON "EmailMessageLog"("automationId", "createdAt");

-- CreateIndex
CREATE INDEX "EmailMessageLog_automationExecutionId_idx" ON "EmailMessageLog"("automationExecutionId");

-- CreateIndex
CREATE INDEX "EmailMessageLog_toEmail_idx" ON "EmailMessageLog"("toEmail");

-- CreateIndex
CREATE INDEX "EmailMessageLog_createdAt_idx" ON "EmailMessageLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignEvent_providerEventId_key" ON "CampaignEvent"("providerEventId");

-- CreateIndex
CREATE INDEX "CampaignEvent_campaignId_type_idx" ON "CampaignEvent"("campaignId", "type");

-- CreateIndex
CREATE INDEX "CampaignEvent_messageId_idx" ON "CampaignEvent"("messageId");

-- CreateIndex
CREATE INDEX "CampaignEvent_type_occurredAt_idx" ON "CampaignEvent"("type", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationPreference_email_key" ON "CommunicationPreference"("email");

-- CreateIndex
CREATE UNIQUE INDEX "EmailUnsubscribe_email_key" ON "EmailUnsubscribe"("email");

-- CreateIndex
CREATE INDEX "EmailUnsubscribe_reason_idx" ON "EmailUnsubscribe"("reason");

-- CreateIndex
CREATE INDEX "EmailAutomation_status_trigger_idx" ON "EmailAutomation"("status", "trigger");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationStep_automationId_key_key" ON "AutomationStep"("automationId", "key");

-- CreateIndex
CREATE INDEX "AutomationExecution_status_nextRunAt_idx" ON "AutomationExecution"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "AutomationExecution_automationId_status_idx" ON "AutomationExecution"("automationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecution_automationId_contactType_contactId_even_key" ON "AutomationExecution"("automationId", "contactType", "contactId", "eventKey");

-- AddForeignKey
ALTER TABLE "EmailCampaign" ADD CONSTRAINT "EmailCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EmailTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "EmailMessageLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessageLog" ADD CONSTRAINT "EmailMessageLog_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessageLog" ADD CONSTRAINT "EmailMessageLog_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "EmailAutomation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessageLog" ADD CONSTRAINT "EmailMessageLog_automationExecutionId_fkey" FOREIGN KEY ("automationExecutionId") REFERENCES "AutomationExecution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEvent" ADD CONSTRAINT "CampaignEvent_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "EmailMessageLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEvent" ADD CONSTRAINT "CampaignEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationStep" ADD CONSTRAINT "AutomationStep_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "EmailAutomation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationStep" ADD CONSTRAINT "AutomationStep_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EmailTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "EmailAutomation"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Permissions (lib/auth/permissions.ts). Inserted here rather than via
-- prisma/seed.ts, whose role step resets grants. Idempotent.
INSERT INTO "Permission" ("id", "key", "description", "createdAt") VALUES
  ('perm_communication_read', 'communication.read', 'View email/WhatsApp templates, campaigns, automations and email analytics', CURRENT_TIMESTAMP),
  ('perm_communication_templates', 'communication.templates', 'Create, edit, activate and delete email and WhatsApp templates; submit WhatsApp templates to Meta', CURRENT_TIMESTAMP),
  ('perm_communication_campaigns', 'communication.campaigns', 'Create, schedule, launch, pause and duplicate email campaigns for any audience; manage the suppression list', CURRENT_TIMESTAMP),
  ('perm_communication_leads', 'communication.leads', 'Create and launch email campaigns for the Leads audience only', CURRENT_TIMESTAMP),
  ('perm_communication_automations', 'communication.automations', 'Create, edit, pause, resume and delete automated email sequences', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- SUPER_ADMIN + ADMIN: every communication key. COUNSELOR: read + leads.
INSERT INTO "RolePermission" ("id", "role", "permissionId")
SELECT 'rp_' || replace(p."key", '.', '_') || '_' || lower(r.role), r.role::"Role", p."id"
FROM "Permission" p
CROSS JOIN (VALUES ('SUPER_ADMIN'), ('ADMIN')) AS r(role)
WHERE p."key" IN ('communication.read', 'communication.templates', 'communication.campaigns', 'communication.leads', 'communication.automations')
ON CONFLICT ("role", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("id", "role", "permissionId")
SELECT 'rp_' || replace(p."key", '.', '_') || '_counselor', 'COUNSELOR'::"Role", p."id"
FROM "Permission" p
WHERE p."key" IN ('communication.read', 'communication.leads')
ON CONFLICT ("role", "permissionId") DO NOTHING;
