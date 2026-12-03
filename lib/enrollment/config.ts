// Enrollment options (class groups, boards, subjects, weekly choices) and the
// zod schemas for them and for demo pricing. Client-safe: the admin settings
// page and the public /enroll wizard both import from here. Stored in
// AppSetting under ENROLLMENT_OPTIONS_KEY / DEMO_PRICING_KEY; these defaults
// apply until an admin saves.

import { z } from "zod";
import { DEMO_CURRENCIES, type DemoPricingConfig } from "@/lib/demo-bookings/pricing";

export const ENROLLMENT_OPTIONS_KEY = "enrollment_options";
export const DEMO_PRICING_KEY = "demo_pricing";

export type ClassGroup = {
  /** Stable key stored on the lead, e.g. "6-8". */
  key: string;
  label: string;
  gradeFrom: number;
  gradeTo: number;
  /** Short line under the label on the selection card. */
  blurb: string;
  /**
   * Plan codes offered for this group (LearningPlan.code). Empty = every
   * active plan that has a fee covering these classes.
   */
  planCodes: string[];
};

export type TimeBand = { key: string; label: string; hint: string };

export type EnrollmentOptions = {
  classGroups: ClassGroup[];
  boards: string[];
  /** Empty = use the active Subject catalog. */
  subjects: string[];
  classesPerWeek: number[];
  days: string[];
  timeBands: TimeBand[];
  /** ONLINE always; OFFLINE only when offered. */
  modes: ("ONLINE" | "OFFLINE")[];
  performanceLevels: string[];
};

export const DEFAULT_ENROLLMENT_OPTIONS: EnrollmentOptions = {
  classGroups: [
    { key: "1-2", label: "Class 1–2", gradeFrom: 1, gradeTo: 2, blurb: "Reading, numbers & curiosity", planCodes: [] },
    { key: "3-5", label: "Class 3–5", gradeFrom: 3, gradeTo: 5, blurb: "Strong basics, good habits", planCodes: [] },
    { key: "6-8", label: "Class 6–8", gradeFrom: 6, gradeTo: 8, blurb: "Concepts that build up", planCodes: [] },
    { key: "9-10", label: "Class 9–10", gradeFrom: 9, gradeTo: 10, blurb: "Board-exam readiness", planCodes: [] },
    { key: "11-12", label: "Class 11–12", gradeFrom: 11, gradeTo: 12, blurb: "Boards & entrance focus", planCodes: [] },
  ],
  boards: ["CBSE", "ICSE", "State Board", "IB", "IGCSE", "Other"],
  subjects: [],
  classesPerWeek: [1, 2, 3, 4, 5, 6],
  days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  timeBands: [
    { key: "MORNING", label: "Morning", hint: "7 AM – 12 PM" },
    { key: "AFTERNOON", label: "Afternoon", hint: "12 PM – 4 PM" },
    { key: "EVENING", label: "Evening", hint: "4 PM – 9 PM" },
  ],
  modes: ["ONLINE"],
  performanceLevels: ["Excellent", "Good", "Average", "Needs support", "Struggling"],
};

const trimmedList = (max: number, itemMax = 60) =>
  z.array(z.string().trim().min(1).max(itemMax)).max(max).transform((l) => Array.from(new Set(l)));

export const classGroupSchema = z
  .object({
    key: z.string().trim().regex(/^[a-z0-9-]{1,20}$/, "Key: lowercase letters, digits and dashes"),
    label: z.string().trim().min(1).max(40),
    gradeFrom: z.number().int().min(1).max(12),
    gradeTo: z.number().int().min(1).max(12),
    blurb: z.string().trim().max(80).default(""),
    planCodes: trimmedList(10, 60).default([]),
  })
  .refine((g) => g.gradeTo >= g.gradeFrom, { message: "‘To’ class must be the same as or after ‘From’", path: ["gradeTo"] });

export const enrollmentOptionsSchema = z
  .object({
    classGroups: z.array(classGroupSchema).min(1, "Keep at least one class group").max(12),
    boards: trimmedList(20).refine((l) => l.length > 0, "Add at least one board"),
    subjects: trimmedList(60),
    classesPerWeek: z
      .array(z.number().int().min(1).max(14))
      .min(1)
      .max(14)
      .transform((l) => Array.from(new Set(l)).sort((a, b) => a - b)),
    days: trimmedList(7, 12).refine((l) => l.length > 0, "Keep at least one day"),
    timeBands: z
      .array(z.object({ key: z.string().trim().regex(/^[A-Z_]{2,20}$/), label: z.string().trim().min(1).max(30), hint: z.string().trim().max(40).default("") }))
      .min(1)
      .max(6),
    modes: z.array(z.enum(["ONLINE", "OFFLINE"])).min(1).transform((l) => Array.from(new Set(l))),
    performanceLevels: trimmedList(10, 40).refine((l) => l.length > 0, "Keep at least one level"),
  })
  .refine((o) => new Set(o.classGroups.map((g) => g.key)).size === o.classGroups.length, {
    message: "Each class group needs a different key",
    path: ["classGroups"],
  });

/** Rupee amounts in the form; stored as paise. */
const rupees = z.number().min(0).max(100_000).transform((r) => Math.round(r * 100));

export const demoPricingFormSchema = z
  .object({
    active: z.boolean(),
    currency: z.enum(DEMO_CURRENCIES),
    initialFee: rupees,
    includedDemos: z.number().int().min(1, "At least the first demo is included").max(10),
    additionalAllowed: z.boolean(),
    additionalFees: z.array(rupees).max(10),
    maxDemosPerLead: z.number().int().min(1).max(50).nullable(),
  })
  .refine((c) => !c.additionalAllowed || c.additionalFees.length > 0, {
    message: "Set the fee for additional demos (0 for free)",
    path: ["additionalFees"],
  })
  .refine((c) => c.maxDemosPerLead == null || c.maxDemosPerLead >= c.includedDemos, {
    message: "The cap can't be lower than the number of included demos",
    path: ["maxDemosPerLead"],
  })
  .transform(
    (c): DemoPricingConfig => ({
      active: c.active,
      currency: c.currency,
      initialFeeMinor: c.initialFee,
      includedDemos: c.includedDemos,
      additionalAllowed: c.additionalAllowed,
      additionalFeesMinor: c.additionalFees,
      maxDemosPerLead: c.maxDemosPerLead,
    }),
  );

/** Plan shown on step 2 for one class group (built server-side from LearningPlan). */
export type EnrollmentPlan = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  bestFor: string | null;
  isFeatured: boolean;
  features: string[];
  basePlan: { name: string; features: string[] } | null;
  /** Hourly rate for this group; null when the plan has no fee for it. */
  rateMinor: number | null;
  rateMaxMinor: number | null;
  currency: string;
  feeNote: string | null;
  /** e.g. "Classes 6–8" — the fee row the rate came from. */
  feeLabel: string | null;
};

export type PublicDemoPricing = Pick<DemoPricingConfig, "active" | "currency" | "initialFeeMinor" | "includedDemos" | "additionalAllowed" | "additionalFeesMinor" | "maxDemosPerLead"> & {
  summary: string;
  paymentsEnabled: boolean;
};

export type EnrollmentBootstrap = {
  options: EnrollmentOptions & { subjects: string[] };
  plansByGroup: Record<string, EnrollmentPlan[]>;
  plansReady: boolean;
  demo: PublicDemoPricing;
};
