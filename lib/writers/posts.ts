import "server-only";
import { createBlogPostSchema } from "@/lib/validation/blog";
import { writerPostStatusSchema } from "@/lib/validation/writer";

export const writerPostSchema = createBlogPostSchema
  .omit({ status: true, reviewNote: true })
  .extend({ status: writerPostStatusSchema.default("DRAFT") });
export const writerPostUpdateSchema = writerPostSchema.partial();

/**
 * Approved writers publish straight to the blog — no editor review step
 * (decision 2026-12-05). Flip to false to bring back the review loop for
 * everyone except writers an editor has marked "trusted".
 */
export const WRITERS_PUBLISH_DIRECTLY = true;

/** Whether this approved writer may publish (and edit live posts) without review. */
export function canPublishDirectly(profile: { trusted: boolean }): boolean {
  return WRITERS_PUBLISH_DIRECTLY || profile.trusted;
}

/** Submissions below this length are thin content — bounce them before an editor sees them. */
export const MIN_SUBMISSION_WORDS = 300;

export function countWords(html: string): number {
  return html.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
}

export const WRITER_POST_SELECT = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  content: true,
  coverImageUrl: true,
  category: true,
  tags: true,
  seoTitle: true,
  seoDescription: true,
  videoUrl: true,
  videoSummary: true,
  videoThumbnailUrl: true,
  status: true,
  reviewNote: true,
  submittedAt: true,
  reviewedAt: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;
