import { z } from "zod";

// Public /enroll submission. Choices (class group, board, plan, days…) are
// checked against the live admin config on the server in
// lib/enrollment/service.ts — the schema only bounds shape and size.

const phone = z
  .string()
  .trim()
  .min(7, "Enter a valid mobile number")
  .max(20)
  .refine((v) => /^\+?[\d\s()-]{7,20}$/.test(v) && v.replace(/\D/g, "").length >= 10, "Enter a valid mobile number");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);

export const enrollmentSchema = z.object({
  // Step 1–2
  classGroup: z.string().trim().min(1, "Choose your child's class group").max(20),
  planCode: z.string().trim().max(60).optional().nullable().transform((v) => v || null),
  // Step 3
  studentClass: z.number().int().min(1).max(12),
  board: z.string().trim().min(1, "Choose a board").max(60),
  boardOther: optionalText(60),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1, "Choose at least one subject").max(12),
  academicPerformance: optionalText(40),
  learningChallenges: optionalText(1000),
  academicGoals: optionalText(1000),
  // Step 4
  classesPerWeek: z.number().int().min(1).max(14),
  preferredDays: z.array(z.string().trim().min(1).max(12)).min(1, "Pick at least one day").max(7),
  preferredTimeBands: z.array(z.string().trim().min(1).max(20)).min(1, "Pick a time of day").max(6),
  learningMode: z.enum(["ONLINE", "OFFLINE"]).default("ONLINE"),
  // Step 5 — student
  studentName: z.string().trim().min(2, "Enter the student's full name").max(120),
  studentDob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date of birth")
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      const age = (Date.now() - d.getTime()) / (365.25 * 86_400_000);
      return !Number.isNaN(d.getTime()) && age >= 3 && age <= 25;
    }, "Check the date of birth"),
  school: optionalText(160),
  // Step 5 — parent
  parentName: z.string().trim().min(2, "Enter the parent's full name").max(120),
  phone,
  whatsapp: phone.optional().nullable().or(z.literal("").transform(() => null)),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  city: z.string().trim().min(2, "Enter your city").max(80),
  state: z.string().trim().min(2, "Enter your state").max(80),
  // Context
  source: z.enum(["qr", "web", "direct"]).default("direct"),
  sourceDetail: optionalText(200),
  /** true = also book a demo now (goes to payment if a fee applies). */
  bookDemo: z.boolean().default(false),
  demoNote: optionalText(300),
  consent: z.literal(true, { error: "Please agree so our team can contact you" }),
  /** Honeypot. */
  website: z.string().max(0).optional(),
});

export type EnrollmentInput = z.infer<typeof enrollmentSchema>;

export const callbackVerifySchema = z.object({
  t: z.string().min(20).max(200),
  razorpay_payment_id: z.string().max(100).optional(),
  razorpay_payment_link_id: z.string().max(100).optional(),
  razorpay_payment_link_reference_id: z.string().max(100).optional(),
  razorpay_payment_link_status: z.string().max(40).optional(),
  razorpay_signature: z.string().max(200).optional(),
});

export const anotherDemoSchema = z.object({
  t: z.string().min(20).max(200),
  subjects: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  demoNote: optionalText(300),
});
