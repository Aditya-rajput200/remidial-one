-- AlterEnum
ALTER TYPE "AiBlogStatus" ADD VALUE 'QUEUED';
ALTER TYPE "AiBlogStatus" ADD VALUE 'GENERATING';
ALTER TYPE "AiBlogStatus" ADD VALUE 'GENERATION_FAILED';

-- AlterTable
ALTER TABLE "AiBlogDraft" ADD COLUMN     "generationError" TEXT;
