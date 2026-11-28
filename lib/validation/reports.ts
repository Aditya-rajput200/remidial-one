import { z } from "zod";

// The teacher's post-class report and homework (Phase 8).

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const oneToFive = z.number().int().min(1).max(5);

export const homeworkInputSchema = z.object({
  title: z.string().trim().min(1, "Give the homework a title.").max(200),
  instructions: optionalText(4000),
  dueAt: z.coerce.date().optional(),
});

export const classReportSchema = z.object({
  attendance: z.enum(["PRESENT", "LATE", "ABSENT"]),
  topicsCovered: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  summary: optionalText(4000),
  understanding: oneToFive.optional(),
  participation: oneToFive.optional(),
  /** The existing 1–10 class score (Booking.mentorRating) the progress charts read. */
  score: z.number().int().min(1).max(10).optional(),
  strengths: optionalText(2000),
  improvements: optionalText(2000),
  remarks: optionalText(2000),
  /** New homework to add with this report. Existing items are edited via /api/homework/[id]. */
  homework: z.array(homeworkInputSchema).max(10).default([]),
});

export const homeworkActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("submit"), note: optionalText(2000) }),
  z.object({ action: z.literal("review"), feedback: optionalText(2000) }),
  z.object({
    action: z.literal("edit"),
    title: z.string().trim().min(1).max(200).optional(),
    instructions: optionalText(4000),
    dueAt: z.coerce.date().nullable().optional(),
  }),
]);

export type ClassReportInput = z.infer<typeof classReportSchema>;
export type HomeworkInput = z.infer<typeof homeworkInputSchema>;
export type HomeworkAction = z.infer<typeof homeworkActionSchema>;
