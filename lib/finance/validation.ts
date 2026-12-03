import { z } from "zod";

const money = z.number().int("Amounts are whole paise").min(0).max(100_000_000_00);
const signedMoney = z.number().int().min(-100_000_000_00).max(100_000_000_00);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

export const departmentSchema = z.object({
  name: text(80).min(2),
  description: optText(300),
  isActive: z.boolean().optional(),
});

export const employeeSchema = z.object({
  name: text(120).min(2),
  departmentId: z.string().nullish(),
  designation: optText(120),
  email: z.string().trim().email().max(200).nullish().or(z.literal("").transform(() => null)),
  phone: optText(30),
  joiningDate: dateKey,
  exitDate: dateKey.nullish(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "EXITED"]).default("ACTIVE"),
  salaryType: z.enum(["MONTHLY_FIXED", "HOURLY", "CONTRACT", "COMMISSION_ONLY"]).default("MONTHLY_FIXED"),
  baseSalaryMinor: money.nullish(),
  variableSalaryMinor: money.nullish(),
  incentiveNote: optText(300),
  payrollFrequency: z.enum(["MONTHLY"]).default("MONTHLY"),
  notes: optText(1000),
  userId: z.string().nullish(),
});

export const salaryRecordSchema = z.object({
  employeeId: z.string().min(1),
  payrollMonth: monthKey,
  /** Omit to compute from the employee's base salary + proration policy. */
  baseMinor: money.nullish(),
  incentiveMinor: money.default(0),
  deductionMinor: money.default(0),
  notes: optText(500),
});

export const salaryUpdateSchema = z.object({
  incentiveMinor: money.optional(),
  deductionMinor: money.optional(),
  baseMinor: money.optional(),
  /** Records a payment: adds to paidMinor. */
  payment: z
    .object({ amountMinor: money.min(1), date: dateKey, method: optText(60), reference: optText(120) })
    .optional(),
  void: z.object({ reason: text(300).min(5) }).optional(),
  notes: optText(500),
  reason: optText(300),
});

export const payrollGenerateSchema = z.object({ payrollMonth: monthKey });

export const categorySchema = z.object({
  name: text(80).min(2),
  budgetGroup: z.enum(["MARKETING", "SALARIES", "HOSTING_SOFTWARE", "OPERATIONS", "SALES", "COUNSELLING", "OTHER"]),
  isActive: z.boolean().optional(),
});

export const expenseSchema = z.object({
  title: text(160).min(2),
  categoryId: z.string().min(1),
  departmentId: z.string().nullish(),
  campaignId: z.string().nullish(),
  vendor: optText(120),
  amountMinor: money.min(1),
  taxMinor: money.default(0),
  expenseDate: dateKey,
  dueDate: dateKey.nullish(),
  paidDate: dateKey.nullish(),
  paidMinor: money.default(0),
  paymentMethod: optText(60),
  costBehaviour: z.enum(["FIXED", "VARIABLE"]).default("VARIABLE"),
  recurrence: z.enum(["NONE", "MONTHLY", "ANNUAL"]).default("NONE"),
  recurrenceEndsAt: dateKey.nullish(),
  isPlanned: z.boolean().default(false),
  attachmentUrl: z.string().url().max(500).nullish(),
  description: optText(1000),
  approve: z.boolean().optional(),
});

export const expenseUpdateSchema = expenseSchema.partial().extend({
  void: z.object({ reason: text(300).min(5) }).optional(),
  reason: optText(300),
});

export const campaignSchema = z.object({
  name: text(120).min(2),
  channel: z.enum(["META_ADS", "GOOGLE_ADS", "INSTAGRAM_ORGANIC", "FACEBOOK_ORGANIC", "SEO", "WEBSITE", "YOUTUBE", "INFLUENCER", "REFERRAL", "WHATSAPP", "OFFLINE", "OTHER"]),
  objective: optText(200),
  utmCampaign: z
    .string()
    .trim()
    .max(100)
    .regex(/^[A-Za-z0-9._\-]*$/, "Letters, numbers, dot, dash and underscore only")
    .nullish()
    .transform((v) => (v ? v.toLowerCase() : null)),
  startDate: dateKey,
  endDate: dateKey.nullish(),
  budgetMinor: money.nullish(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "COMPLETED"]).default("ACTIVE"),
  attributionWindowDays: z.number().int().min(1).max(730).optional(),
  notes: optText(1000),
});

const count = z.number().int().min(0).max(1_000_000_000).nullish();
export const campaignMetricSchema = z.object({
  metricDate: dateKey,
  impressions: count,
  clicks: count,
  leads: count,
  qualifiedLeads: count,
  demosBooked: count,
  demosCompleted: count,
  payingCustomers: count,
  attributedRevenueMinor: money.nullish(),
  dataSource: z.enum(["MANUAL", "IMPORT", "API"]).default("MANUAL"),
  notes: optText(500),
});

export const leadAttributionSchema = z.object({
  campaignId: z.string().nullable(),
});

export const budgetSchema = z.object({
  periodMonth: monthKey,
  lines: z
    .array(
      z.object({
        group: z.enum(["MARKETING", "SALARIES", "HOSTING_SOFTWARE", "OPERATIONS", "SALES", "COUNSELLING", "OTHER"]),
        plannedMinor: money,
        notes: optText(300),
      }),
    )
    .max(7),
});

export const payoutCreateSchema = z.object({
  mentorId: z.string().min(1),
  periodMonth: monthKey,
  adjustmentMinor: signedMoney.default(0),
  notes: optText(500),
  scheduledFor: dateKey.nullish(),
});

export const payoutUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "PROCESSING", "PAID", "FAILED", "ON_HOLD"]),
  reference: optText(120),
  method: optText(60),
  failureReason: optText(300),
  notes: optText(500),
  paidAt: dateKey.nullish(),
});

export const periodActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("close"), checklist: z.record(z.string(), z.boolean()), note: optText(500) }),
  z.object({ action: z.literal("reopen"), reason: text(500).min(10, "Give a reason of at least 10 characters") }),
]);
