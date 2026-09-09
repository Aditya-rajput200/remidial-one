-- CreateEnum
CREATE TYPE "AiBlogStatus" AS ENUM ('DRAFT', 'OUTLINE_READY', 'NEEDS_REVIEW', 'PUBLISHED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AiSearchIntent" AS ENUM ('INFORMATIONAL', 'COMMERCIAL', 'LOCAL', 'TRANSACTIONAL');

-- CreateEnum
CREATE TYPE "AiBlogAuthorType" AS ENUM ('AI', 'HUMAN_EDITED');

-- AlterTable
ALTER TABLE "BlogPost" ADD COLUMN     "faqSchema" JSONB;

-- CreateTable
CREATE TABLE "AiBlogDraft" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "slug" TEXT,
    "topic" TEXT NOT NULL,
    "primaryKeyword" TEXT NOT NULL,
    "secondaryKeywords" JSONB NOT NULL DEFAULT '[]',
    "searchIntent" "AiSearchIntent" NOT NULL DEFAULT 'INFORMATIONAL',
    "targetWordCount" INTEGER NOT NULL DEFAULT 1000,
    "actualWordCount" INTEGER,
    "outline" JSONB,
    "sourcedFacts" JSONB NOT NULL DEFAULT '[]',
    "content" TEXT,
    "metaDescription" TEXT,
    "faqSchema" JSONB,
    "internalLinks" JSONB,
    "qaReport" JSONB,
    "status" "AiBlogStatus" NOT NULL DEFAULT 'DRAFT',
    "rejectionReason" TEXT,
    "authorType" "AiBlogAuthorType" NOT NULL DEFAULT 'AI',
    "authorId" TEXT,
    "businessContext" JSONB,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "blogPostId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "AiBlogDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiBlogDraft_slug_key" ON "AiBlogDraft"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "AiBlogDraft_blogPostId_key" ON "AiBlogDraft"("blogPostId");

-- CreateIndex
CREATE INDEX "AiBlogDraft_status_updatedAt_idx" ON "AiBlogDraft"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "AiBlogDraft" ADD CONSTRAINT "AiBlogDraft_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiBlogDraft" ADD CONSTRAINT "AiBlogDraft_blogPostId_fkey" FOREIGN KEY ("blogPostId") REFERENCES "BlogPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;
