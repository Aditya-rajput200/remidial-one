-- Undo 20261208130000_seed_existing_blog_view_counts, which gave published
-- posts a random starting view count (1–100). Every post's count is reset to
-- the real views recorded by first-party analytics ("PageView", collected
-- since 2026-12-01): one per browser session, the same rule the live counter
-- (/api/blog/[slug]/view + BlogViewTracker) uses. From here on, viewCount only
-- grows through that real counter; new posts start at 0.
UPDATE "BlogPost" b
SET "viewCount" = COALESCE((
  SELECT count(DISTINCT v."sessionId")::int
  FROM "PageView" v
  WHERE v."path" = '/blog/' || b."slug"
), 0);
