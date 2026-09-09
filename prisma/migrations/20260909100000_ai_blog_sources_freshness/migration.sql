-- AlterTable
ALTER TABLE "AiBlogDraft" ADD COLUMN     "sourcesUsed" JSONB,
ADD COLUMN     "reviewDueAt" TIMESTAMP(3);
