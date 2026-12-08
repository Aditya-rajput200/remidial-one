-- Parent reviews (2026-12-08): private review links for families, consented
-- testimonials, and Google review follow-through. Additive only.

-- CreateEnum
CREATE TYPE "ParentReviewStage" AS ENUM ('AFTER_DEMO', 'FIRST_MONTH', 'MANUAL');

-- CreateTable
CREATE TABLE "ParentReview" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "stage" "ParentReviewStage" NOT NULL,
    "leadId" TEXT,
    "demoClassId" TEXT,
    "studentId" TEXT,
    "parentName" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "rating" INTEGER,
    "comment" TEXT,
    "displayName" TEXT,
    "city" TEXT,
    "consentToPublish" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" TIMESTAMP(3),
    "emailSentAt" TIMESTAMP(3),
    "googleClickedAt" TIMESTAMP(3),
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParentReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParentReview_token_key" ON "ParentReview"("token");
CREATE UNIQUE INDEX "ParentReview_demoClassId_key" ON "ParentReview"("demoClassId");
CREATE UNIQUE INDEX "ParentReview_studentId_stage_key" ON "ParentReview"("studentId", "stage");
CREATE INDEX "ParentReview_published_submittedAt_idx" ON "ParentReview"("published", "submittedAt");
CREATE INDEX "ParentReview_createdAt_idx" ON "ParentReview"("createdAt");

-- AddForeignKey
ALTER TABLE "ParentReview" ADD CONSTRAINT "ParentReview_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CounsellingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ParentReview" ADD CONSTRAINT "ParentReview_demoClassId_fkey" FOREIGN KEY ("demoClassId") REFERENCES "DemoClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ParentReview" ADD CONSTRAINT "ParentReview_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
