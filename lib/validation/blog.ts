import { z } from "zod";
import { parseBlogVideoUrl } from "@/lib/blog/video";

export const createBlogPostSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().max(100).optional(),
  excerpt: z.string().trim().min(1).max(400),
  content: z.string().trim().min(1),
  coverImageUrl: z.string().trim().url().optional().nullable(),
  category: z.string().trim().max(60).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  seoTitle: z.string().trim().max(70).optional().nullable(),
  seoDescription: z.string().trim().max(160).optional().nullable(),
  videoUrl: z.string().trim().url().max(500).optional().nullable().refine((url) => !url || parseBlogVideoUrl(url) !== null, {
    message: "Use a YouTube or Instagram video URL.",
  }),
  videoSummary: z.string().trim().max(3000).optional().nullable(),
  videoThumbnailUrl: z.string().trim().url().max(500).optional().nullable().refine((url) => !url || url.startsWith("https://"), {
    message: "Thumbnail image URLs must use HTTPS.",
  }),
  status: z.enum(["DRAFT", "PUBLISHED", "IN_REVIEW", "CHANGES_REQUESTED"]).default("DRAFT"),
  // Editor feedback for the writer when sending a submission back.
  reviewNote: z.string().trim().max(2000).optional().nullable(),
});

export const updateBlogPostSchema = createBlogPostSchema.partial();
