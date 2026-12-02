import "server-only";
import { createBlogPostSchema } from "@/lib/validation/blog";
import { writerPostStatusSchema } from "@/lib/validation/writer";

export const writerPostSchema = createBlogPostSchema
  .omit({ status: true, reviewNote: true })
  .extend({ status: writerPostStatusSchema.default("DRAFT") });
export const writerPostUpdateSchema = writerPostSchema.partial();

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
  status: true,
  reviewNote: true,
  submittedAt: true,
  reviewedAt: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;
