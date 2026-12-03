import { z } from "zod";

const meetingUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "Paste a full meeting link starting with https://");

export const bookDemoSchema = z.object({
  leadId: z.string().min(1),
  mentorId: z.string().min(1, "Choose a teacher."),
  subjectId: z.string().min(1, "Choose a subject."),
  gradeLabel: z.string().trim().max(60).optional().nullable(),
  scheduledAt: z.coerce.date(),
  durationMinutes: z.number().int().min(15).max(120).default(45),
  mode: z.enum(["ONLINE", "OFFLINE"]).default("ONLINE"),
  meetingUrl,
  instructions: z.string().trim().max(1000).optional().nullable(),
  allowOutsideHours: z.boolean().optional(),
  demoBookingId: z.string().min(1).max(60).optional().nullable(),
});

export const demoActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    scheduledAt: z.coerce.date(),
    mentorId: z.string().min(1).optional(),
    durationMinutes: z.number().int().min(15).max(120).optional(),
    meetingUrl: meetingUrl.optional(),
    reason: z.string().trim().max(500).optional(),
    allowOutsideHours: z.boolean().optional(),
  }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(1, "Give a reason.").max(500) }),
  z.object({
    action: z.literal("complete"),
    outcome: z.enum(["COMPLETED", "NO_SHOW"]),
    counselorFeedback: z.string().trim().max(2000).optional().nullable(),
    familyFeedback: z.string().trim().max(2000).optional().nullable(),
    familyRating: z.number().int().min(1).max(5).optional().nullable(),
    nextAction: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("feedback"),
    counselorFeedback: z.string().trim().max(2000).optional().nullable(),
    familyFeedback: z.string().trim().max(2000).optional().nullable(),
    familyRating: z.number().int().min(1).max(5).optional().nullable(),
    nextAction: z.string().trim().max(500).optional().nullable(),
  }),
]);

export const teacherDemoFeedbackSchema = z.object({
  teacherFeedback: z.string().trim().min(1, "Write a short note.").max(2000),
  teacherRating: z.number().int().min(1).max(5).optional().nullable(),
});

export const matchQuerySchema = z.object({
  subjectId: z.string().min(1),
  classLabel: z.string().trim().max(60).optional(),
  slots: z.array(z.string().trim().max(40)).max(3).default([]),
  durationMinutes: z.coerce.number().int().min(15).max(120).default(60),
  includeAll: z.coerce.boolean().optional(),
});
