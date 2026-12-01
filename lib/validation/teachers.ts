import { z } from "zod";
import { setAvailabilitySchema } from "@/lib/validation/availability";

const optionalCap = (max: number) => z.number().int().min(1).max(max).nullable().optional();

export const adminAvailabilitySchema = setAvailabilitySchema.extend({
  timezone: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .optional()
    .refine((tz) => {
      if (!tz) return true;
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Unknown time zone — use an IANA name like Asia/Kolkata."),
  maxStudents: optionalCap(200),
  maxClassesPerDay: optionalCap(24),
  maxHoursPerWeek: optionalCap(80),
});

export const unavailabilitySchema = z
  .object({
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    reason: z.string().trim().max(200).optional().nullable(),
  })
  .refine((v) => v.endsAt > v.startsAt, { message: "The end must be after the start.", path: ["endsAt"] })
  .refine((v) => v.endsAt.getTime() - v.startsAt.getTime() <= 120 * 86_400_000, {
    message: "Block at most 120 days at a time.",
    path: ["endsAt"],
  });

export const classFeedbackSchema = z.object({
  teachingQuality: z.number().int().min(1).max(5),
  clarity: z.number().int().min(1).max(5),
  punctuality: z.number().int().min(1).max(5),
  overall: z.number().int().min(1).max(5),
  review: z.string().trim().max(1500).optional().nullable(),
});
