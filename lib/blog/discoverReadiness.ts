import "server-only";
import sharp from "sharp";
import { prisma } from "@/lib/db/prisma";
import { checkHeadline } from "@/lib/blog/headline";
import { MIN_COVER_WIDTH } from "@/lib/blog/coverSize";
import { contentModifiedAt } from "@/lib/blog/contentUpdate";
import { isOwnBlobUrl } from "@/lib/blog/coverImages";

// Google Discover readiness of published posts, for the admin blog page:
// cover image size (Discover needs ≥1200px wide for a large card), headline
// guard results, and what went live inside Discover's ~72-hour freshness
// window. See docs/seo/google-discover-plan.md (Phase 6).

export type CoverStatus = "ok" | "small" | "missing" | "external" | "unreadable";

export type ReadinessPost = {
  id: string;
  slug: string;
  title: string;
  publishedAt: string;
  updatedAt: string | null;
  cover: { status: CoverStatus; width?: number; height?: number };
  headline: { fails: number; warns: number; first: string | null };
};

export type DiscoverReadiness = {
  totals: {
    published: number;
    coverOk: number;
    coverNeedsWork: number;
    headlineFails: number;
    headlineWarns: number;
    freshPosts: number;
  };
  /** Posts with at least one problem, worst first. */
  needsWork: ReadinessPost[];
  /** Published or materially updated in the last 72 h. */
  fresh: ReadinessPost[];
  checkedAt: string;
};

const FRESH_WINDOW_MS = 72 * 60 * 60 * 1000;

type Size = { width: number; height: number };

// Cover sizes, per URL, for this server instance. Blob URLs are immutable
// (a new upload gets a new URL), so a hit never goes stale. Failures are not
// cached — a slow network once shouldn't mark a cover broken for good.
const sizeCache = new Map<string, Size>();

async function readSize(url: string, headerOnly: boolean): Promise<Size | null> {
  try {
    // PNG/WebP/most JPEGs carry their size in the first few KB, so a ranged
    // read avoids downloading 1–2 MB covers just to measure them.
    const res = await fetch(url, {
      headers: headerOnly ? { Range: "bytes=0-65535" } : {},
      signal: AbortSignal.timeout(headerOnly ? 8000 : 20000),
    });
    if (!res.ok) return null;
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
    return meta.width && meta.height ? { width: meta.width, height: meta.height } : null;
  } catch {
    return null;
  }
}

async function coverSize(url: string): Promise<Size | null> {
  const cached = sizeCache.get(url);
  if (cached) return cached;
  const size = (await readSize(url, true)) ?? (await readSize(url, false));
  if (size) sizeCache.set(url, size);
  return size;
}

async function coverStatus(url: string | null): Promise<ReadinessPost["cover"]> {
  if (!url) return { status: "missing" };
  if (!isOwnBlobUrl(url)) return { status: "external" };
  const size = await coverSize(url);
  if (!size) return { status: "unreadable" };
  return { status: size.width >= MIN_COVER_WIDTH ? "ok" : "small", ...size };
}

/** Runs `fn` over `items` with at most `limit` in flight. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const severity = (p: ReadinessPost) =>
  p.headline.fails * 10 + (p.cover.status === "missing" || p.cover.status === "small" ? 5 : 0) + (p.cover.status === "unreadable" ? 3 : 0) + p.headline.warns;

export async function getDiscoverReadiness(now: Date = new Date()): Promise<DiscoverReadiness> {
  const posts = await prisma.blogPost.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, coverImageUrl: true, publishedAt: true, contentUpdatedAt: true, createdAt: true },
  });

  const rows = await mapLimit(posts, 4, async (p): Promise<ReadinessPost> => {
    const issues = checkHeadline(p.title);
    const publishedAt = p.publishedAt ?? p.createdAt;
    const modified = contentModifiedAt(p);
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      publishedAt: publishedAt.toISOString(),
      updatedAt: modified.getTime() > publishedAt.getTime() ? modified.toISOString() : null,
      cover: await coverStatus(p.coverImageUrl),
      headline: {
        fails: issues.filter((i) => i.level === "fail").length,
        warns: issues.filter((i) => i.level === "warn").length,
        first: issues[0] ? `${issues[0].check}: ${issues[0].detail}` : null,
      },
    };
  });

  const coverBad = (r: ReadinessPost) => r.cover.status !== "ok";
  const isFresh = (r: ReadinessPost) => now.getTime() - Date.parse(r.updatedAt ?? r.publishedAt) <= FRESH_WINDOW_MS;
  const fresh = rows.filter(isFresh);

  return {
    totals: {
      published: rows.length,
      coverOk: rows.filter((r) => r.cover.status === "ok").length,
      coverNeedsWork: rows.filter(coverBad).length,
      headlineFails: rows.filter((r) => r.headline.fails > 0).length,
      headlineWarns: rows.filter((r) => r.headline.fails === 0 && r.headline.warns > 0).length,
      freshPosts: fresh.length,
    },
    needsWork: rows.filter((r) => coverBad(r) || r.headline.fails > 0 || r.headline.warns > 0).sort((a, b) => severity(b) - severity(a)),
    fresh,
    checkedAt: now.toISOString(),
  };
}
