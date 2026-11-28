import { z } from "zod";

// Packages and advance payment (docs/enhancement-audit-and-plan.md Phase 4).

/**
 * Prices are entered in major units (rupees) by a human and stored in minor
 * units (paise). Parsing happens here, once, so no route or component does its
 * own multiply — and `Math.round` after ×100 avoids the float artefacts that
 * make 19.99 become 1998.
 */
const priceMajor = z
  .number()
  .positive("Enter a price above zero.")
  .max(10_000_000, "That price looks wrong.")
  .transform((rupees) => Math.round(rupees * 100));

const classCount = z.number().int().min(1, "At least one class.").max(500);

export const PACKAGE_KINDS = ["FIXED_CLASSES", "MONTHLY", "CUSTOM"] as const;

export const createPackageSchema = z.object({
  name: z.string().trim().min(1, "Give the package a name.").max(120),
  description: z.string().trim().max(1000).optional(),
  kind: z.enum(PACKAGE_KINDS).default("FIXED_CLASSES"),
  classCount,
  /** Rupees in, paise out. */
  price: priceMajor,
  currency: z.string().trim().length(3).default("INR"),
  validityDays: z.number().int().min(1).max(730).default(90),
  subjectIds: z.array(z.string().min(1)).max(20).default([]),
});

export const updatePackageSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  classCount: classCount.optional(),
  price: priceMajor.optional(),
  validityDays: z.number().int().min(1).max(730).optional(),
  isActive: z.boolean().optional(),
  subjectIds: z.array(z.string().min(1)).max(20).optional(),
});

export const assignPackageSchema = z
  .object({
    /** Copy from the catalog. Omit to define a one-off package inline. */
    packageId: z.string().min(1).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    kind: z.enum(PACKAGE_KINDS).optional(),
    classesPurchased: classCount.optional(),
    price: priceMajor.optional(),
    currency: z.string().trim().length(3).optional(),
    validityDays: z.number().int().min(1).max(730).optional(),
    paymentDueDate: z.coerce.date().optional(),
    subjectIds: z.array(z.string().min(1)).max(20).optional(),
    notes: z.string().trim().max(1000).optional(),
    /** Create the Razorpay link and email the parent straight away. */
    requestPaymentNow: z.boolean().default(false),
  })
  .refine((value) => value.packageId || (value.name && value.classesPurchased && value.price), {
    message: "Pick a catalog package, or give a name, class count and price.",
  });

export const cancelPackageSchema = z.object({
  reason: z.string().trim().min(1, "Give a reason — it's kept in the audit log.").max(500),
});

export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type AssignPackageRequest = z.infer<typeof assignPackageSchema>;
