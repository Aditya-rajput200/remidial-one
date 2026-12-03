/**
 * Admin-configurable billing policy and seller profile, stored in AppSetting
 * ("billing_policy", "billing_profile"). This file is pure (normalisers +
 * defaults) so client screens and tests can import it; reads/writes live in
 * lib/billing/settings.ts.
 */

export type BillingCycle = "SINGLE_CLASS" | "WEEKLY" | "MONTHLY" | "PREPAID";
export const BILLING_CYCLES: BillingCycle[] = ["SINGLE_CLASS", "WEEKLY", "MONTHLY", "PREPAID"];

export const CYCLE_LABEL: Record<BillingCycle, string> = {
  SINGLE_CLASS: "Single class",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  PREPAID: "Class package",
};

export type NoShowPolicy = "DEDUCT" | "NO_DEDUCT";

export type BillingPolicy = {
  /** Default discount per cycle, in bps. A plan's own discountBps overrides. */
  cycleDiscountBps: Record<BillingCycle, number>;
  /** Whether a student no-show uses up a class credit. */
  noShowPolicy: NoShowPolicy;
  /** When a no-show is deducted, whether the teacher earns for it. */
  noShowTeacherPaid: boolean;
  /** Platform's minimum net contribution target, bps of collections (1500 = 15%). */
  minPlatformMarginBps: number;
  /** Estimated gateway fee, bps of collections — for profitability previews only. */
  estimatedGatewayFeeBps: number;
  /** Other direct platform cost per collection, bps — previews only. */
  estimatedOtherDirectCostBps: number;
  reminders: {
    email: boolean;
    inApp: boolean;
    /** WhatsApp needs a connected provider and consent; off until both exist. */
    whatsapp: boolean;
    /** Remaining-credit levels that trigger a reminder. */
    lowCreditThresholds: number[];
    /** Days before the period ends to remind, per cycle (0 = on the day). */
    renewalDaysBefore: { WEEKLY: number[]; MONTHLY: number[] };
    /** Days before an unpaid package's due date (0 = on the day). */
    dueDaysBefore: number[];
    overdueEveryDays: number;
    maxOverdueReminders: number;
    maxSendAttempts: number;
  };
};

export const DEFAULT_BILLING_POLICY: BillingPolicy = {
  cycleDiscountBps: { SINGLE_CLASS: 0, WEEKLY: 200, MONTHLY: 500, PREPAID: 0 },
  noShowPolicy: "DEDUCT",
  noShowTeacherPaid: true,
  minPlatformMarginBps: 1500,
  estimatedGatewayFeeBps: 200,
  estimatedOtherDirectCostBps: 0,
  reminders: {
    email: true,
    inApp: true,
    whatsapp: false,
    lowCreditThresholds: [5, 2, 1, 0],
    renewalDaysBefore: { WEEKLY: [1, 0], MONTHLY: [5, 2, 0] },
    dueDaysBefore: [1, 0],
    overdueEveryDays: 3,
    maxOverdueReminders: 3,
    maxSendAttempts: 3,
  },
};

const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : fallback;
};
const intList = (v: unknown, lo: number, hi: number, fallback: number[]) => {
  if (!Array.isArray(v)) return fallback;
  const out = [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n >= lo && n <= hi))].sort((a, b) => b - a);
  return out;
};

/** Merges a stored (possibly partial or stale) policy over the defaults. */
export function normalizeBillingPolicy(raw: unknown): BillingPolicy {
  const d = DEFAULT_BILLING_POLICY;
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BillingPolicy> & Record<string, unknown>;
  const cd = (r.cycleDiscountBps ?? {}) as Partial<Record<BillingCycle, number>>;
  const rem = (r.reminders ?? {}) as Partial<BillingPolicy["reminders"]>;
  const rdb = (rem.renewalDaysBefore ?? {}) as Partial<BillingPolicy["reminders"]["renewalDaysBefore"]>;
  return {
    cycleDiscountBps: {
      SINGLE_CLASS: clampInt(cd.SINGLE_CLASS, 0, 10000, d.cycleDiscountBps.SINGLE_CLASS),
      WEEKLY: clampInt(cd.WEEKLY, 0, 10000, d.cycleDiscountBps.WEEKLY),
      MONTHLY: clampInt(cd.MONTHLY, 0, 10000, d.cycleDiscountBps.MONTHLY),
      PREPAID: clampInt(cd.PREPAID, 0, 10000, d.cycleDiscountBps.PREPAID),
    },
    noShowPolicy: r.noShowPolicy === "NO_DEDUCT" ? "NO_DEDUCT" : "DEDUCT",
    noShowTeacherPaid: typeof r.noShowTeacherPaid === "boolean" ? r.noShowTeacherPaid : d.noShowTeacherPaid,
    minPlatformMarginBps: clampInt(r.minPlatformMarginBps, 0, 10000, d.minPlatformMarginBps),
    estimatedGatewayFeeBps: clampInt(r.estimatedGatewayFeeBps, 0, 10000, d.estimatedGatewayFeeBps),
    estimatedOtherDirectCostBps: clampInt(r.estimatedOtherDirectCostBps, 0, 10000, d.estimatedOtherDirectCostBps),
    reminders: {
      email: typeof rem.email === "boolean" ? rem.email : d.reminders.email,
      inApp: typeof rem.inApp === "boolean" ? rem.inApp : d.reminders.inApp,
      whatsapp: typeof rem.whatsapp === "boolean" ? rem.whatsapp : d.reminders.whatsapp,
      lowCreditThresholds: intList(rem.lowCreditThresholds, 0, 100, d.reminders.lowCreditThresholds),
      renewalDaysBefore: {
        WEEKLY: intList(rdb.WEEKLY, 0, 6, d.reminders.renewalDaysBefore.WEEKLY),
        MONTHLY: intList(rdb.MONTHLY, 0, 30, d.reminders.renewalDaysBefore.MONTHLY),
      },
      dueDaysBefore: intList(rem.dueDaysBefore, 0, 30, d.reminders.dueDaysBefore),
      overdueEveryDays: clampInt(rem.overdueEveryDays, 1, 30, d.reminders.overdueEveryDays),
      maxOverdueReminders: clampInt(rem.maxOverdueReminders, 0, 20, d.reminders.maxOverdueReminders),
      maxSendAttempts: clampInt(rem.maxSendAttempts, 1, 10, d.reminders.maxSendAttempts),
    },
  };
}

/** Seller details printed on invoices. Never invented: blank until an admin fills it in. */
export type BillingProfile = {
  legalName: string;
  address: string;
  email: string;
  phone: string;
  /** GSTIN — only printed when set. */
  taxId: string;
  /** e.g. "GST". Only used when taxRateBps > 0. */
  taxLabel: string;
  taxRateBps: number;
  pricesIncludeTax: boolean;
  invoiceFooter: string;
};

export const DEFAULT_BILLING_PROFILE: BillingProfile = {
  legalName: "Remedial One",
  address: "",
  email: "",
  phone: "",
  taxId: "",
  taxLabel: "",
  taxRateBps: 0,
  pricesIncludeTax: true,
  invoiceFooter: "",
};

export function normalizeBillingProfile(raw: unknown): BillingProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BillingProfile>;
  const str = (v: unknown, max: number, fb: string) => (typeof v === "string" ? v.trim().slice(0, max) : fb);
  return {
    legalName: str(r.legalName, 200, DEFAULT_BILLING_PROFILE.legalName) || DEFAULT_BILLING_PROFILE.legalName,
    address: str(r.address, 500, ""),
    email: str(r.email, 200, ""),
    phone: str(r.phone, 40, ""),
    taxId: str(r.taxId, 40, ""),
    taxLabel: str(r.taxLabel, 40, ""),
    taxRateBps: clampInt(r.taxRateBps, 0, 10000, 0),
    pricesIncludeTax: typeof r.pricesIncludeTax === "boolean" ? r.pricesIncludeTax : true,
    invoiceFooter: str(r.invoiceFooter, 1000, ""),
  };
}

/** The discount a plan gets: its own override, else the cycle default. */
export function effectiveCycleDiscountBps(plan: { billingCycle: BillingCycle; discountBps: number | null }, policy: BillingPolicy): number {
  return plan.discountBps ?? policy.cycleDiscountBps[plan.billingCycle];
}
