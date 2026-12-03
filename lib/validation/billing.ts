import { z } from "zod";

const id = z.string().trim().min(1).max(64);
const cycle = z.enum(["SINGLE_CLASS", "WEEKLY", "MONTHLY", "PREPAID"]);
/** Rupees from a form (number or "1,234.50") -> integer paise. */
const rupees = z
  .union([z.number(), z.string()])
  .transform((v, ctx) => {
    const text = String(v).replace(/[,\s₹]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
      ctx.addIssue({ code: "custom", message: "Enter an amount in rupees, up to 2 decimals" });
      return z.NEVER;
    }
    const [w, f = ""] = text.split(".");
    return Number(w) * 100 + Number(f.padEnd(2, "0"));
  });
const bps = z.number().int().min(0).max(10000);

export const createOrderSchema = z.object({
  studentId: id,
  planId: id,
  promoCode: z.string().trim().max(40).optional().nullable(),
  renewalOfId: id.optional().nullable(),
});

export const quoteSchema = z.object({ studentId: id, planId: id, promoCode: z.string().trim().max(40).optional().nullable() });

export const verifySchema = z.object({
  razorpay_order_id: z.string().trim().regex(/^order_[A-Za-z0-9]+$/),
  razorpay_payment_id: z.string().trim().regex(/^pay_[A-Za-z0-9]+$/),
  razorpay_signature: z.string().trim().regex(/^[a-f0-9]{64}$/),
});

export const planSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional().nullable(),
    billingCycle: cycle,
    classCount: z.number().int().min(1).max(500),
    price: rupees,
    validityDays: z.number().int().min(1).max(3650),
    discountBps: bps.nullable().optional(),
    gradeFrom: z.number().int().min(1).max(12).nullable().optional(),
    gradeTo: z.number().int().min(1).max(12).nullable().optional(),
    classDurationMinutes: z.number().int().min(15).max(240).default(60),
    selfServe: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(10000).default(0),
    subjectIds: z.array(id).max(50).default([]),
  })
  .refine((v) => v.gradeFrom == null || v.gradeTo == null || v.gradeFrom <= v.gradeTo, { message: "Class range is reversed", path: ["gradeTo"] })
  .refine((v) => v.billingCycle !== "SINGLE_CLASS" || v.classCount === 1, { message: "A single-class plan has exactly 1 class", path: ["classCount"] });

export const planUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  billingCycle: cycle.optional(),
  classCount: z.number().int().min(1).max(500).optional(),
  price: rupees.optional(),
  validityDays: z.number().int().min(1).max(3650).optional(),
  discountBps: bps.nullable().optional(),
  gradeFrom: z.number().int().min(1).max(12).nullable().optional(),
  gradeTo: z.number().int().min(1).max(12).nullable().optional(),
  classDurationMinutes: z.number().int().min(15).max(240).optional(),
  selfServe: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
  subjectIds: z.array(id).max(50).optional(),
  /** Why the price changed — stored on the revision. */
  reason: z.string().trim().max(300).optional(),
  effectiveFrom: z.coerce.date().optional(),
});

export const previewSchema = z.object({
  price: rupees,
  discountBps: bps,
  promoPercentBps: bps.optional(),
  teacherShareBps: bps.optional(),
});

export const discountRuleSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "3–30 letters, digits, - or _").nullable().optional(),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).nullable().optional(),
    percentBps: bps.nullable().optional(),
    flat: rupees.nullable().optional(),
    maxDiscount: rupees.nullable().optional(),
    minOrder: rupees.nullable().optional(),
    cycles: z.array(cycle).default([]),
    packageIds: z.array(id).max(100).default([]),
    validFrom: z.coerce.date().nullable().optional(),
    validUntil: z.coerce.date().nullable().optional(),
    maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
    stackable: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.percentBps != null || v.flat != null, { message: "Set a percentage or a flat amount", path: ["percentBps"] });

export const revenueShareSchema = z.object({
  mentorId: id.nullable(),
  teacherShareBps: bps,
  effectiveFrom: z.coerce.date(),
  reason: z.string().trim().min(3).max(300),
});

export const walletAdjustSchema = z.object({
  studentId: id,
  lotId: id,
  credits: z.number().int().min(-500).max(500).refine((n) => n !== 0, "Cannot adjust by 0"),
  reason: z.string().trim().min(5).max(500),
  requestId: z.string().trim().min(8).max(64),
});

export const extendSchema = z.object({ newValidUntil: z.coerce.date(), reason: z.string().trim().min(5).max(500) });

export const refundSchema = z.object({
  amount: rupees,
  creditsToReverse: z.number().int().min(0).max(500),
  reason: z.string().trim().min(5).max(500),
});

export const issueUpdateSchema = z.object({ id, status: z.enum(["OPEN", "RESOLVED", "IGNORED"]), note: z.string().trim().max(500).optional() });
