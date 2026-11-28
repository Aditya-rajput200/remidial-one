import { z } from "zod";

// Counsellor-led student onboarding and teacher assignment
// (docs/enhancement-audit-and-plan.md Phase 3).

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

export const REQUIREMENT_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "DROPPED"] as const;

export const requirementInputSchema = z.object({
  subjectId: z.string().min(1, "Pick a subject."),
  gradeLabel: optionalText(60),
  goals: optionalText(1000),
  classesPerWeek: z.number().int().min(1).max(14).default(1),
  preferredSlots: z.array(z.string().trim().min(1).max(80)).max(14).default([]),
  /** Null clears the assignment; omitted leaves it untouched on an update. */
  assignedMentorId: z.string().min(1).nullable().optional(),
});

export const parentInputSchema = z.object({
  name: z.string().trim().min(1, "Enter the parent's name.").max(120),
  email,
  phone: optionalText(30),
  relation: optionalText(40),
});

export const onboardStudentSchema = z.object({
  // Convert an existing account rather than creating one. When set, `email`
  // is ignored — the profile is already bound to a user.
  studentProfileId: z.string().min(1).optional(),

  name: z.string().trim().min(1, "Enter the student's name.").max(120),
  email,
  phone: optionalText(30),
  whatsapp: optionalText(30),
  grade: optionalText(60),
  board: optionalText(60),
  school: optionalText(160),
  city: optionalText(80),
  curriculum: optionalText(80),
  learningGoals: optionalText(2000),
  preferredTime: optionalText(120),

  assignedCounsellorId: z.string().min(1).nullable().optional(),
  requirements: z.array(requirementInputSchema).max(12).default([]),
  parent: parentInputSchema.optional(),

  /** Closes the originating website inquiry and logs the conversion. */
  counsellingRequestId: z.string().min(1).optional(),
});

export const updateRequirementSchema = z.object({
  gradeLabel: optionalText(60),
  goals: optionalText(1000),
  classesPerWeek: z.number().int().min(1).max(14).optional(),
  preferredSlots: z.array(z.string().trim().min(1).max(80)).max(14).optional(),
  assignedMentorId: z.string().min(1).nullable().optional(),
  status: z.enum(REQUIREMENT_STATUSES).optional(),
  /** Required when moving an already-assigned requirement to a different teacher. */
  reason: optionalText(500),
});

export const assignCounsellorSchema = z.object({
  assignedCounsellorId: z.string().min(1).nullable(),
});

export type OnboardStudentInput = z.infer<typeof onboardStudentSchema>;
export type RequirementInput = z.infer<typeof requirementInputSchema>;
export type UpdateRequirementInput = z.infer<typeof updateRequirementSchema>;
export type ParentInput = z.infer<typeof parentInputSchema>;
