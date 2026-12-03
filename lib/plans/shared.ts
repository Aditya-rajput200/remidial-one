// Learning plans (Plan A / Plan A+) — client-safe types and helpers shared by
// /admin/plans and /student/plans. Money is integer paise throughout.

export type PlanFee = {
  id: string;
  gradeFrom: number;
  gradeTo: number;
  stageLabel: string | null;
  rateMinor: number;
  rateMaxMinor: number | null;
  currency: string;
  note: string | null;
};

export type AdminPlan = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  bestFor: string | null;
  features: string[];
  basePlanId: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
  fees: PlanFee[];
};

export type StudentPlan = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  bestFor: string | null;
  isFeatured: boolean;
  /** What this plan adds on top of its base plan. */
  features: string[];
  /** Inherited from the base plan ("Everything in Plan A, plus …"). */
  basePlan: { id: string; name: string; features: string[] } | null;
  /** The fee row for the student's class, or null if the class is unknown / not covered. */
  fee: PlanFee | null;
  /** Every class group, used when the student's class is unknown. */
  fees: PlanFee[];
};

export type StudentPlansResponse = {
  studentClass: string | null;
  classNumber: number | null;
  plans: StudentPlan[];
};

export function classGroupLabel(fee: Pick<PlanFee, "gradeFrom" | "gradeTo">): string {
  return fee.gradeFrom === fee.gradeTo ? `Class ${fee.gradeFrom}` : `Classes ${fee.gradeFrom}–${fee.gradeTo}`;
}

function rupees(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
}

/** "₹700" or "₹900–₹1,200". */
export function formatRate(fee: Pick<PlanFee, "rateMinor" | "rateMaxMinor" | "currency">): string {
  const low = rupees(fee.rateMinor, fee.currency);
  return fee.rateMaxMinor && fee.rateMaxMinor !== fee.rateMinor ? `${low}–${rupees(fee.rateMaxMinor, fee.currency)}` : low;
}

export function feeForClass<T extends Pick<PlanFee, "gradeFrom" | "gradeTo">>(fees: T[], classNumber: number | null): T | null {
  if (classNumber == null) return null;
  return fees.find((f) => f.gradeFrom <= classNumber && classNumber <= f.gradeTo) ?? null;
}

/** Percentage premium of one fee over another for the same class group, e.g. 20. */
export function premiumPercent(fee: Pick<PlanFee, "rateMinor">, base: Pick<PlanFee, "rateMinor"> | null): number | null {
  if (!base || base.rateMinor <= 0) return null;
  return Math.round((fee.rateMinor / base.rateMinor - 1) * 100);
}
