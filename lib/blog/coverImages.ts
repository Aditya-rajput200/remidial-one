import { SITE_URL } from "@/lib/seo";
import { OG_RATIOS, OG_RATIO_KEYS, isOgRatio, type OgRatio } from "@/lib/og/ratios";

// Fixed-size derivatives of a blog post's cover, served by
// app/og/blog/[slug]/[ratio]/route.tsx (sizes in lib/og/ratios.ts). Because
// the route always outputs those exact sizes, og:image width/height are known
// without storing the original upload's dimensions.

export const COVER_RATIOS = OG_RATIOS;
export type CoverRatio = OgRatio;
export const isCoverRatio = isOgRatio;

/**
 * Absolute URL of one derivative. `version` (the post's updatedAt) busts the
 * CDN cache when the cover changes, since the path itself stays the same.
 */
export function blogCoverImageUrl(slug: string, ratio: CoverRatio, version: Date): string {
  return `${SITE_URL}/og/blog/${encodeURIComponent(slug)}/${ratio}?v=${version.getTime().toString(36)}`;
}

/** All three derivatives, widest first — for Article JSON-LD `image`. */
export function blogCoverImageUrls(slug: string, version: Date): string[] {
  return OG_RATIO_KEYS.map((ratio) => blogCoverImageUrl(slug, ratio, version));
}

// Only covers we host are fetched and re-encoded by the og route; anything else
// (a manually pasted external URL) falls back to the branded card.
export function isOwnBlobUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
