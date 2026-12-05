-- Honest "last updated" date for blog posts (2026-12-05).
-- docs/seo/google-discover-plan.md, Phase 2.
--
-- ADDITIVE ONLY: one nullable column on "BlogPost". Nothing is dropped.
--
-- Backfill keeps today's public behaviour: a published post whose updatedAt
-- is more than a day after it went live keeps that as its "Updated" date;
-- everything else starts at its publish date. Drafts stay NULL until they
-- are first published.

-- AlterTable
ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "contentUpdatedAt" TIMESTAMP(3);

-- Backfill
UPDATE "BlogPost"
SET "contentUpdatedAt" = CASE
  WHEN "updatedAt" - COALESCE("publishedAt", "createdAt") > INTERVAL '1 day' THEN "updatedAt"
  ELSE COALESCE("publishedAt", "createdAt")
END
WHERE "status" = 'PUBLISHED' AND "contentUpdatedAt" IS NULL;
