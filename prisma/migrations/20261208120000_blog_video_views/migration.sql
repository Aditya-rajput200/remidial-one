-- Related video metadata and public blog view counts.
ALTER TABLE "BlogPost"
  ADD COLUMN "videoUrl" TEXT,
  ADD COLUMN "videoSummary" TEXT,
  ADD COLUMN "videoThumbnailUrl" TEXT,
  ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;
