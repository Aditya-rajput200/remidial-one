import { prisma } from "@/lib/db/prisma";
import { BYLINE_AUTHOR_SELECT, resolveByline } from "@/lib/blog/byline";
import { contentModifiedAt } from "@/lib/blog/contentUpdate";
import { COVER_RATIOS, blogCoverImageUrl } from "@/lib/blog/coverImages";
import { BLOG_FEED_LIMIT, renderBlogFeed } from "@/lib/blog/feed";
import { isRedirectedPath } from "@/lib/seo/redirects";

// GET /blog/feed.xml — RSS 2.0 of the latest published posts (lib/blog/feed.ts).
// A static segment, so it wins over /blog/[slug]. Regenerated at most every
// 10 minutes; CDN-cached for an hour after that.
export const revalidate = 600;

export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    take: BLOG_FEED_LIMIT,
    select: {
      slug: true,
      title: true,
      excerpt: true,
      category: true,
      tags: true,
      publishedAt: true,
      contentUpdatedAt: true,
      createdAt: true,
      updatedAt: true,
      author: { select: BYLINE_AUTHOR_SELECT },
      aiDraft: { select: { id: true } },
    },
  });

  const xml = renderBlogFeed(
    posts
      .filter((p) => !isRedirectedPath(`/blog/${p.slug}`))
      .map((p) => ({
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        authorName: resolveByline(p).name,
        category: p.category,
        tags: p.tags,
        publishedAt: p.publishedAt ?? p.createdAt,
        modifiedAt: contentModifiedAt(p),
        image: { url: blogCoverImageUrl(p.slug, "16x9", p.updatedAt), ...COVER_RATIOS["16x9"] },
      })),
  );

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
