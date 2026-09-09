import { z } from "zod";

/**
 * Zod schemas for the automated AI blog pipeline — both the API route inputs
 * and the shapes we expect back from the LLM at each stage. Same Zod v4 style
 * as the rest of lib/validation.
 */

export const SEARCH_INTENTS = ["INFORMATIONAL", "COMMERCIAL", "LOCAL", "TRANSACTIONAL"] as const;

export const businessContextSchema = z
  .object({
    businessName: z.string().trim().min(1).max(120),
    industry: z.string().trim().min(1).max(160),
    city: z.string().trim().min(1).max(120),
    brandVoice: z.string().trim().min(1).max(400),
  })
  .partial();

// --- route inputs ----------------------------------------------------------

export const categorySchema = z.string().trim().min(1).max(60);

/** One topic row — shared by the single setup form and the bulk queue. */
export const topicInputSchema = z.object({
  topic: z.string().trim().min(3).max(300),
  primaryKeyword: z.string().trim().min(2).max(120),
  secondaryKeywords: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  targetWordCount: z.number().int().min(300).max(5000).default(1000),
  searchIntent: z.enum(SEARCH_INTENTS).default("INFORMATIONAL"),
  category: categorySchema.default("General"),
});

export const generateOutlineSchema = topicInputSchema.extend({
  businessContext: businessContextSchema.optional(),
});

/** Bulk-add: many topic rows queued at once, outlines generated later. */
export const bulkCreateSchema = z.object({
  items: z.array(topicInputSchema).min(1).max(50),
  businessContext: businessContextSchema.optional(),
  // Greenlight every queued row for the daily auto-generation cron.
  autoApprove: z.boolean().default(false),
  // Applied to every row that doesn't carry its own category column.
  category: categorySchema.default("General"),
});

export const setAutoApproveSchema = z.object({ autoApproved: z.boolean() });

/** PATCH /api/admin/blog/ai/[id] — light field edits from the list. */
export const patchDraftSchema = z
  .object({ autoApproved: z.boolean().optional(), category: categorySchema.optional() })
  .refine((v) => v.autoApproved !== undefined || v.category !== undefined, {
    message: "Nothing to update",
  });

export const cronBatchSchema = z.object({ count: z.coerce.number().int().min(1).max(5).default(1) });

const outlineHeadingSchema = z.object({
  heading: z.string().trim().min(1),
  level: z.enum(["h2", "h3", "h4"]).default("h2"),
  bullets: z.array(z.string().trim().min(1)).default([]),
});

/** `{description, sourceHint?}` — tolerant of the LLM returning bare strings. */
export const factNeededSchema = z
  .array(
    z
      .union([
        z.string().trim().min(1),
        z.object({ description: z.string().trim().min(1), sourceHint: z.string().trim().max(300).optional() }),
      ])
      .transform((v): { description: string; sourceHint?: string } =>
        typeof v === "string" ? { description: v } : v,
      ),
  )
  .default([]);

/** `{fact, sourceUrl?}` — tolerant of legacy bare strings from older drafts. */
export const sourcedFactSchema = z
  .array(
    z
      .union([
        z.string().trim().min(1).max(600),
        z.object({ fact: z.string().trim().min(1).max(600), sourceUrl: z.string().trim().max(500).optional() }),
      ])
      .transform((v): { fact: string; sourceUrl?: string } => (typeof v === "string" ? { fact: v } : v)),
  )
  .max(50)
  .default([]);

export const structureFlagsSchema = z
  .object({
    needsComparisonTable: z.boolean(),
    needsStepByStep: z.boolean(),
    needsQuickSummaryTable: z.boolean(),
  })
  .partial()
  .default({});

export const approvedOutlineSchema = z.object({
  titleOptions: z.array(z.string().trim().min(1)).min(1).max(6),
  metaDescription: z.string().trim().min(1).max(320),
  outline: z.array(outlineHeadingSchema).min(1),
  faqQuestions: z.array(z.string().trim().min(1)).default([]),
  internalLinkSuggestions: z
    .array(z.object({ anchorText: z.string().trim().min(1), targetType: z.string().trim().min(1) }))
    .default([]),
  factsNeeded: factNeededSchema,
  structureFlags: structureFlagsSchema,
});

export const generateDraftSchema = z.object({
  blogPostId: z.string().min(1),
  approvedOutline: approvedOutlineSchema,
  chosenTitle: z.string().trim().min(1).max(200),
  sourcedFacts: sourcedFactSchema,
});

export const qaReviewSchema = z.object({
  blogPostId: z.string().min(1),
  // Optional manual edits to persist before the review runs, so "re-run QA
  // after editing" reviews exactly what the reviewer sees.
  content: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  metaDescription: z.string().trim().min(1).max(320).optional(),
});

export const approveSchema = z.object({
  blogPostId: z.string().min(1),
  finalContent: z.string().trim().min(1).optional(),
  finalTitle: z.string().trim().min(1).max(200).optional(),
  finalMetaDescription: z.string().trim().min(1).max(320).optional(),
  internalLinks: z
    .array(z.object({ anchorText: z.string().trim().min(1), targetUrl: z.string().trim().min(1) }))
    .optional(),
});

export const rejectSchema = z.object({
  blogPostId: z.string().min(1),
  reason: z.string().trim().max(1000).optional(),
});

export const regenerateSchema = z.object({
  blogPostId: z.string().min(1),
  stage: z.enum(["outline", "draft"]),
  feedback: z.string().trim().max(1000).optional(),
});

export const AI_BLOG_STATUSES = [
  "QUEUED",
  "GENERATING",
  "GENERATION_FAILED",
  "DRAFT",
  "OUTLINE_READY",
  "NEEDS_REVIEW",
  "PUBLISHED",
  "REJECTED",
] as const;

export const listQuerySchema = z.object({
  status: z.enum(AI_BLOG_STATUSES).optional(),
});

// --- LLM response shapes -------------------------------------------------------

export const outlineResponseSchema = approvedOutlineSchema;

export const draftMetaSchema = z.object({
  wordCount: z.number().optional(),
  title: z.string().trim().min(1).optional(),
  metaDescription: z.string().trim().optional(),
  slug: z.string().trim().optional(),
  schemaFaq: z.array(z.object({ question: z.string().trim().min(1), answer: z.string().trim().min(1) })).default([]),
  internalLinks: z
    .array(z.object({ anchorText: z.string().trim().min(1), targetType: z.string().trim().min(1) }))
    .default([]),
  sourcesUsed: z
    .array(z.object({ fact: z.string().trim().min(1), sourceUrl: z.string().trim().min(1) }))
    .default([]),
});

export const qaReportSchema = z.object({
  checklist: z
    .array(
      z.object({
        check: z.string().trim().min(1),
        status: z.enum(["pass", "fail", "warn"]),
        detail: z.string().trim().default(""),
      }),
    )
    .default([]),
  keywordDensity: z.number().default(0),
  fleschScore: z.number().default(0),
  actualWordCount: z.number().default(0),
  unverifiedClaims: z.array(z.string().trim().min(1)).default([]),
  complianceRiskClaims: z.array(z.string().trim().min(1)).default([]),
  genericPhrasing: z.array(z.string().trim().min(1)).default([]),
  titleContentMismatch: z.string().trim().default("none"),
  suggestedAdditions: z.array(z.string().trim().min(1)).default([]),
  verdict: z.enum(["READY_TO_PUBLISH", "NEEDS_REVISION"]),
});

export type ApprovedOutline = z.infer<typeof approvedOutlineSchema>;
export type QaReport = z.infer<typeof qaReportSchema>;
export type DraftMeta = z.infer<typeof draftMetaSchema>;
export type StructureFlags = z.infer<typeof structureFlagsSchema>;
export type SourcedFactInput = z.infer<typeof sourcedFactSchema>[number];
