import { z } from "zod";
import { ALL_DAYS, SCHEDULE_PERIODS } from "@/lib/classes/recurrence";

// Class scheduling (docs/enhancement-audit-and-plan.md Phases 5 and 8).

/** 15-minute granularity, up to a 4-hour class. */
const durationMinutes = z
  .number()
  .int()
  .min(15, "A class is at least 15 minutes.")
  .max(240, "A class is at most 4 hours.")
  .refine((value) => value % 15 === 0, { message: "Use 15-minute steps." });

const futureInstant = z.coerce
  .date()
  .refine((date) => date.getTime() > Date.now(), { message: "Pick a time in the future." });

export const scheduleClassSchema = z.object({
  requirementId: z.string().min(1, "Pick the subject to schedule."),
  /** The first class. Its wall-clock time is the time of every class in the series. */
  scheduledAt: futureInstant,
  durationMinutes: durationMinutes.default(60),
  /**
   * How long the timetable runs from the first class: 1/2/3 days, 1/2 weeks or
   * 1/2 months. "1D" is a single class.
   */
  period: z.enum(SCHEDULE_PERIODS).default("1D"),
  /**
   * Weekdays to hold class on, 0 = Sunday. All seven (the default) is daily;
   * untick Sunday for "daily except Sunday", or pick a few for e.g. Mon/Wed/Fri.
   */
  daysOfWeek: z
    .array(z.number().int().min(0).max(6))
    .min(1, "Pick at least one day of the week.")
    .max(7)
    .default([...ALL_DAYS])
    .transform((days) => [...new Set(days)].sort()),
  /** Optional planned topic for every class in the series (usually set later, per class). */
  plannedTopic: z.string().trim().max(200).optional(),
  note: z.string().trim().max(2000).optional(),
});

/**
 * Sets (or clears) a class's planned topic. Either a free-text title, or a
 * catalog topic id whose name is copied in as the title — free text stays the
 * thing displayed, so a topic that isn't in the catalog yet is never blocked.
 */
export const setTopicSchema = z.object({
  plannedTopic: z.string().trim().max(200).nullable(),
  topicId: z.string().min(1).nullable().optional(),
});

export const updateClassSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    scheduledAt: futureInstant,
    durationMinutes: durationMinutes.optional(),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("cancel"),
    // Required: a cancelled class is the thing a parent asks about, so it
    // must be answerable from the record without guessing.
    reason: z.string().trim().min(1, "Give a reason for cancelling.").max(500),
  }),
]);

export const calendarQuerySchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
  studentId: z.string().min(1).optional(),
  mentorId: z.string().min(1).optional(),
  subjectId: z.string().min(1).optional(),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW", "RESCHEDULED"]).optional(),
});

export type ScheduleClassInput = z.infer<typeof scheduleClassSchema>;
export type SetTopicInput = z.infer<typeof setTopicSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
