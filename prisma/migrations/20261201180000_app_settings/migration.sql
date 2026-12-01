-- CreateTable
-- IF NOT EXISTS: on 2026-12-01 the live DB already had this table (created
-- outside `migrate`, e.g. by `db push`) without a _prisma_migrations row.
-- This lets `migrate deploy` record the migration either way.
CREATE TABLE IF NOT EXISTS "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
