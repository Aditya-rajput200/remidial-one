-- Give already-published posts a modest initial count for the new view metric.
-- Existing nonzero counts are preserved; newly created posts keep the default 0.
UPDATE "BlogPost"
SET "viewCount" = floor(random() * 100)::INTEGER + 1
WHERE "status" = 'PUBLISHED'
  AND "viewCount" = 0;
