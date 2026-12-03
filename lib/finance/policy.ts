/**
 * Finance policy — the configurable rules the engine applies. Client-safe
 * (types, defaults, validation); the AppSetting read/write lives in
 * ./policy.server.ts. Every rule the brief left open is a setting here with a
 * documented default rather than a silent assumption
 * (docs/business-finance-analytics.md §3).
 */
import { z } from "zod";

export const FINANCE_POLICY_KEY = "finance_policy";

export const targetEntrySchema = z.object({
  /** 1500 = 15%. */
  bps: z.number().int().min(0).max(10_000),
  /** First month this target applies to, "YYYY-MM". */
  effectiveFrom: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  setById: z.string().nullable().optional(),
  setAt: z.string().optional(),
  note: z.string().max(300).nullable().optional(),
});

export const financePolicySchema = z.object({
  /** Profit-target history; the target for a month is the latest entry at or before it. */
  profitTargets: z.array(targetEntrySchema).min(1).max(120),
  /**
   * Reference share used only where no TeacherEarning row exists yet (the
   * forecast and "attributed gross profit"). Real splits always come from the
   * snapshotted bps on each TeacherEarning.
   */
  referenceTeacherShareBps: z.number().int().min(0).max(10_000),
  /**
   * Demo booking fees: PLATFORM = recognised as platform revenue when paid
   * (no teacher share); EXCLUDE = shown as collections only.
   */
  demoFeeTreatment: z.enum(["PLATFORM", "EXCLUDE"]),
  /** Expense tax (GST on bills): COST = part of the expense; EXCLUDE = input credit, left out. */
  expenseTaxTreatment: z.enum(["COST", "EXCLUDE"]),
  /** Payroll proration for a mid-month join/exit. */
  payrollProration: z.enum(["CALENDAR_DAYS", "NONE"]),
  /** Alert when the month's salary commitment exceeds this (paise). Null = off. */
  salaryCommitmentLimitMinor: z.number().int().min(0).nullable(),
  /** Default attribution window for new campaigns (days after first touch). */
  attributionWindowDays: z.number().int().min(1).max(730),
  /** Credits ≤ this count as "almost exhausted". */
  lowCreditThreshold: z.number().int().min(0).max(50),
  /** Package expiring within this many days = "approaching expiry". */
  expiryWarningDays: z.number().int().min(1).max(90),
});

export type FinancePolicy = z.infer<typeof financePolicySchema>;
export type ProfitTargetEntry = z.infer<typeof targetEntrySchema>;

export const DEFAULT_FINANCE_POLICY: FinancePolicy = {
  profitTargets: [{ bps: 1500, effectiveFrom: "2026-01", setById: null, note: "Founder's default: 15% of eligible collections" }],
  referenceTeacherShareBps: 7000,
  demoFeeTreatment: "PLATFORM",
  expenseTaxTreatment: "COST",
  payrollProration: "CALENDAR_DAYS",
  salaryCommitmentLimitMinor: null,
  attributionWindowDays: 90,
  lowCreditThreshold: 2,
  expiryWarningDays: 14,
};

/** Target (bps) in force for a "YYYY-MM" month. */
export function targetBpsFor(monthKey: string, targets: ProfitTargetEntry[]): number {
  const applicable = [...targets]
    .filter((t) => t.effectiveFrom <= monthKey)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (applicable.length) return applicable[0].bps;
  // Before the first entry: the earliest target still describes intent.
  return [...targets].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))[0]?.bps ?? 1500;
}

export const ACCOUNTING_BASIS =
  "Cash collections are shown separately from earned revenue. Teaching revenue is recognised per delivered class from the class-credit ledger (TeacherEarning); expenses and salaries are recognised in the month they are incurred (accrual). Operating profit is before tax.";
