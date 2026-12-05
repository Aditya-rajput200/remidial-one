import sharp from "sharp";
import { prisma } from "@/lib/db/prisma";
import { SITE_URL } from "@/lib/seo";
import { brandTitleCard } from "@/lib/og/titleCard";
import { COVER_RATIOS, isCoverRatio, isOwnBlobUrl } from "@/lib/blog/coverImages";

// GET /og/blog/{slug}/{16x9|4x3|1x1} — the post's cover cropped to an exact
// 1200px-wide size (og:image, twitter:image and the three Article JSON-LD
// images Google Discover asks for). Posts without a usable cover get a branded
// title card at the same size, so no post falls back to the generic site card.
//
// A plain route handler (not opengraph-image) for one stable URL per ratio —
// see app/og/tuition/[slug]/route.tsx for why.

const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";
const DOMAIN = SITE_URL.replace(/^https?:\/\//, "");

async function cropCover(url: string, width: number, height: number): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const input = Buffer.from(await res.arrayBuffer());
    const out = await sharp(input)
      .rotate() // honour EXIF orientation
      .resize(width, height, { fit: "cover", position: sharp.strategy.attention })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

export async function GET(_req: Request, ctx: RouteContext<"/og/blog/[slug]/[ratio]">) {
  const { slug, ratio } = await ctx.params;
  if (!isCoverRatio(ratio)) return new Response("Not found", { status: 404 });

  const post = await prisma.blogPost.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { title: true, category: true, coverImageUrl: true },
  });
  if (!post) return new Response("Not found", { status: 404 });

  const { width, height } = COVER_RATIOS[ratio];
  if (post.coverImageUrl && isOwnBlobUrl(post.coverImageUrl)) {
    const jpeg = await cropCover(post.coverImageUrl, width, height);
    if (jpeg) {
      return new Response(jpeg as BodyInit, { headers: { "Content-Type": "image/jpeg", "Cache-Control": CACHE } });
    }
  }
  return brandTitleCard({ title: post.title, label: post.category, footer: `${DOMAIN}/blog`, width, height, cacheControl: CACHE });
}
