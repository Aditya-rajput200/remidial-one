import { z } from "zod";
import { LEAD_STAGES } from "@/lib/leads/stages";
import { isValidSlot } from "@/lib/matching/slots";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v === null || v === "" ? null : v));

const slots = z
  .array(z.string().trim().refine(isValidSlot, "Use a time like 17:00-18:00 or Mon 17:00-18:00."))
  .max(3, "Give at most three preferred slots.");

const leadFields = {
  parentName: z.string().trim().max(120).optional(),
  studentName: z.string().trim().min(1, "Enter the student's name.").max(120).optional(),
  relation: z.enum(["parent", "student", "other", "unknown"]).optional(),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => (v ? v.toLowerCase() : v === undefined ? undefined : null))
    .pipe(z.string().email("Enter a valid email address.").nullable().optional()),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(30).optional(),
  whatsapp: optionalText(30),
  leadType: z.enum(["PARENT", "STUDENT", "TEACHER", "OTHER"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  source: optionalText(80),
  communicationPreference: z.enum(["CALL", "WHATSAPP", "EMAIL"]).nullable().optional(),
  preferredLanguage: optionalText(60),
  classBand: optionalText(60),
  board: optionalText(40),
  school: optionalText(160),
  subjects: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  learningGoals: optionalText(2000),
  focusArea: optionalText(200),
  city: optionalText(80),
  country: optionalText(80),
  residency: z.enum(["INDIA", "NRI", "INTERNATIONAL"]).nullable().optional(),
  timezone: optionalText(60),
  learningMode: z.enum(["ONLINE", "OFFLINE", "HYBRID"]).nullable().optional(),
  expectedStartDate: z.coerce.date().nullable().optional(),
  preferredSlots: slots.optional(),
  preferredTime: optionalText(60),
  budget: optionalText(120),
  interestedPackageId: z.string().min(1).nullable().optional(),
  selectedPackageId: z.string().min(1).nullable().optional(),
  ebookDownloaded: z.boolean().optional(),
  demoRequested: z.boolean().optional(),
  message: optionalText(2000),
  internalNotes: optionalText(4000),
};

export const createLeadSchema = z.object({
  ...leadFields,
  studentName: z.string().trim().min(1, "Enter the student's name.").max(120),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(30),
  assignedCounselorId: z.string().min(1).nullable().optional(),
  /** Create even though a lead with this phone/email exists. */
  force: z.boolean().optional(),
});

export const updateLeadSchema = z.object(leadFields);

export const assignCounselorSchema = z.object({
  counselorId: z.string().min(1).nullable(),
});

export const changeStageSchema = z
  .object({
    stage: z.enum(LEAD_STAGES),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.stage === "LOST" && !data.reason) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reason"], message: "Say why the lead was lost." });
    }
  });

export const leadActivitySchema = z.object({
  outcome: z.enum([
    "CALL_NO_ANSWER",
    "CALL_CONNECTED",
    "EMAILED",
    "WHATSAPP_SENT",
    "SCHEDULED_CALL",
    "NOT_INTERESTED",
    "OTHER",
  ]),
  note: z.string().trim().max(2000).optional(),
  nextFollowUpAt: z.coerce.date().optional(),
});
