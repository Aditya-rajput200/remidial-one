-- Runtime URL redirects (2026-12-05) — /admin/redirects + proxy.ts.
--
-- ADDITIVE ONLY: one new enum and one new table. Nothing existing changes.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "RedirectKind" AS ENUM ('MANUAL', 'AUTO_URL_CHANGE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "UrlRedirect" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL DEFAULT 301,
    "kind" "RedirectKind" NOT NULL DEFAULT 'MANUAL',
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UrlRedirect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "UrlRedirect_source_key" ON "UrlRedirect"("source");
CREATE INDEX IF NOT EXISTS "UrlRedirect_active_idx" ON "UrlRedirect"("active");
CREATE INDEX IF NOT EXISTS "UrlRedirect_destination_idx" ON "UrlRedirect"("destination");
