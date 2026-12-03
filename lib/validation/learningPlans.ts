import { z } from "zod";

// Learning plans & class-wise hourly fees (/admin/plans). Rates are entered in
// rupees and stored in paise, converted here once — same rule as payments.ts.

const rupeesToPaise = z
  .number()
  .positive("Enter a rate above zero.")
  .max(1_000_000, "That rate looks wrong.")
  .transform((rupees) => Math.round(rupees * 100));

const grade = z.number().int().min(1).max(12);

export const planFeeSchema = z
  .object({
    gradeFrom: grade,
    gradeTo: grade,
    stageLabel: z.string().trim().max(60).nullable().optional(),
    /** Rupees per hour. */
    rate: rupeesToPaise,
    /** Upper end of a range, rupees per hour. Null/omitted for a single rate. */
    rateMax: rupeesToPaise.nullable().optional(),
    note: z.string().trim().max(300).nullable().optional(),
  })
  .refine((f) => f.gradeTo >= f.gradeFrom, { message: "'To' class must be the same as or after 'From' class.", path: ["gradeTo"] })
  .refine((f) => f.rateMax == null || f.rateMax >= f.rate, { message: "The upper rate must be at least the lower rate.", path: ["rateMax"] });

const feesSchema = z
  .array(planFeeSchema)
  .max(12)
  .refine(
    (fees) =>
      fees.every((a, i) => fees.every((b, j) => i === j || a.gradeTo < b.gradeFrom || b.gradeTo < a.gradeFrom)),
    { message: "Two class groups overlap — each class can only have one rate per plan." },
  );

const features = z.array(z.string().trim().min(1).max(160)).max(40);

export const createPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes, e.g. plan-b."),
  name: z.string().trim().min(1, "Give the plan a name.").max(60),
  tagline: z.string().trim().min(1, "Add a short tagline.").max(120),
  description: z.string().trim().min(1, "Add a description.").max(1000),
  bestFor: z.string().trim().max(500).nullable().optional(),
  features: features.default([]),
  basePlanId: z.string().min(1).nullable().optional(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  fees: feesSchema.default([]),
});

export const updatePlanSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  tagline: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().min(1).max(1000).optional(),
  bestFor: z.string().trim().max(500).nullable().optional(),
  features: features.optional(),
  basePlanId: z.string().min(1).nullable().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  /** Replaces the plan's whole fee table when present. */
  fees: feesSchema.optional(),
});

export type PlanFeeInput = z.infer<typeof planFeeSchema>;
