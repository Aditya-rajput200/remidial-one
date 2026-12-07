import "server-only";
import { prisma } from "@/lib/db/prisma";
import { redirectedBlogSlugs } from "@/lib/seo/redirects";
import { BYLINE_AUTHOR_SELECT, resolveByline } from "@/lib/blog/byline";
import type { BlogPostPreview } from "@/components/ui/BlogPostCard";

export const BLOG_PAGE_SIZE = 9;

const PREVIEW_SELECT = {
  slug: true,
  title: true,
  excerpt: true,
  coverImageUrl: true,
  category: true,
  publishedAt: true,
  viewCount: true,
  content: true,
  author: { select: BYLINE_AUTHOR_SELECT },
  aiDraft: { select: { id: true } },
} as const;

type PreviewRow = Awaited<ReturnType<typeof prisma.blogPost.findMany<{ select: typeof PREVIEW_SELECT }>>>[number];

function toPreview({ content, publishedAt, author, aiDraft, ...post }: PreviewRow): BlogPostPreview {
  const wordCount = content.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  // Cards credit the same person the post page does (writer / editorial author / staff).
  const byline = resolveByline({ author, aiDraft });
  return {
    ...post,
    author: { name: byline.name, avatarUrl: byline.avatarUrl },
    publishedAt: publishedAt ? publishedAt.toISOString() : null,
    readTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
  };
}

const PUBLIC_WHERE = { status: "PUBLISHED" as const, slug: { notIn: redirectedBlogSlugs } };

/** One page (1-based) of the public blog listing, newest first. */
export async function getBlogListing(page: number): Promise<{ posts: BlogPostPreview[]; total: number }> {
  // Plain Promise.all, not $transaction — these are independent reads for a
  // paginated listing, and Neon's pooled endpoint can be slow to hand over a
  // connection for a batch transaction (cold-start latency), which was
  // tripping Prisma's "Unable to start a transaction in the given time"
  // error. A post published between these two calls making the count
  // momentarily stale by one is harmless here.
  const [posts, total] = await Promise.all([
    prisma.blogPost.findMany({
      where: PUBLIC_WHERE,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * BLOG_PAGE_SIZE,
      take: BLOG_PAGE_SIZE,
      select: PREVIEW_SELECT,
    }),
    prisma.blogPost.count({ where: PUBLIC_WHERE }),
  ]);

  return { total, posts: posts.map(toPreview) };
}

/** Up to `take` other posts, same category first, then the newest overall. */
export async function getRelatedPosts(post: { id: string; category: string | null }, take = 3): Promise<BlogPostPreview[]> {
  const sameCategory = post.category
    ? await prisma.blogPost.findMany({
        where: { ...PUBLIC_WHERE, category: post.category, id: { not: post.id } },
        orderBy: { publishedAt: "desc" },
        take,
        select: PREVIEW_SELECT,
      })
    : [];
  const rest =
    sameCategory.length < take
      ? await prisma.blogPost.findMany({
          where: {
            status: "PUBLISHED",
            id: { not: post.id },
            slug: { notIn: [...redirectedBlogSlugs, ...sameCategory.map((p) => p.slug)] },
          },
          orderBy: { publishedAt: "desc" },
          take: take - sameCategory.length,
          select: PREVIEW_SELECT,
        })
      : [];
  return [...sameCategory, ...rest].map(toPreview);
}

/** Every published post by one author (author pages). */
export async function getAuthorPosts(authorId: string): Promise<BlogPostPreview[]> {
  const posts = await prisma.blogPost.findMany({
    where: { ...PUBLIC_WHERE, authorId },
    orderBy: { publishedAt: "desc" },
    take: 60,
    select: PREVIEW_SELECT,
  });
  return posts.map(toPreview);
}
