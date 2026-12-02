import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .refine((v) => v == null || /^https:\/\/[^\s]+$/i.test(v), { message: "Links must start with https://" });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

/** The writer application / public author profile (/write/apply, /write/profile). */
export const writerProfileSchema = z.object({
  displayName: z.string().trim().min(2, "Please enter your full name").max(80),
  headline: z.string().trim().min(10, "Add a one-line headline (at least 10 characters)").max(140),
  bio: z
    .string()
    .trim()
    .min(150, "Your intro should be at least 150 characters — readers (and Google) want to know who you are")
    .max(2000),
  avatarUrl: optionalUrl,
  jobTitle: optionalText(80),
  organization: optionalText(120),
  location: optionalText(80),
  yearsExperience: z.coerce.number().int().min(0).max(60).nullable().optional(),
  expertise: z.array(z.string().trim().min(2).max(50)).min(1, "Add at least one subject or topic you know well").max(12),
  credentials: z.array(z.string().trim().min(3).max(160)).max(10).default([]),
  websiteUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  twitterUrl: optionalUrl,
  youtubeUrl: optionalUrl,
  instagramUrl: optionalUrl,
  motivation: optionalText(1500),
  sampleWorkUrl: optionalUrl,
});
export type WriterProfileInput = z.infer<typeof writerProfileSchema>;

export const writerPostStatusSchema = z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED"]);

/** Editor decisions on a writer application (/admin/blog/writers). */
export const writerReviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), trusted: z.boolean().optional() }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(5).max(1000) }),
  z.object({ action: z.literal("suspend"), reason: z.string().trim().min(5).max(1000) }),
  z.object({ action: z.literal("reinstate") }),
  z.object({ action: z.literal("set_trusted"), trusted: z.boolean() }),
]);
