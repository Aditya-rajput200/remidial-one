import "server-only";
import { prisma } from "@/lib/db/prisma";
import { redirectedBlogSlugs } from "@/lib/seo/redirects";
import type { BlogPostPreview } from "@/components/ui/BlogPostCard";

export const BLOG_PAGE_SIZE = 9;

/** One page (1-based) of the public blog listing, newest first. */
export async function getBlogListing(page: number): Promise<{ posts: BlogPostPreview[]; total: number }> {
  const where = { status: "PUBLISHED" as const, slug: { notIn: redirectedBlogSlugs } };

  // Plain Promise.all, not $transaction — these are independent reads for a
  // paginated listing, and Neon's pooled endpoint can be slow to hand over a
  // connection for a batch transaction (cold-start latency), which was
  // tripping Prisma's "Unable to start a transaction in the given time"
  // error. A post published between these two calls making the count
  // momentarily stale by one is harmless here.
  const [posts, total] = await Promise.all([
    prisma.blogPost.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * BLOG_PAGE_SIZE,
      take: BLOG_PAGE_SIZE,
      select: {
        slug: true,
        title: true,
        excerpt: true,
        coverImageUrl: true,
        category: true,
        publishedAt: true,
        content: true,
        author: { select: { name: true, avatarUrl: true } },
      },
    }),
    prisma.blogPost.count({ where }),
  ]);

  return {
    total,
    posts: posts.map(({ content, publishedAt, ...post }) => {
      const wordCount = content.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
      return {
        ...post,
        publishedAt: publishedAt ? publishedAt.toISOString() : null,
        readTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
      };
    }),
  };
}
