/**
 * The profitability calculation. Pure — every number in comes from the
 * engine, already summed from source records.
 *
 * Platform revenue      = Σ platform share of recognised teaching revenue
 *                         (+ demo fees when policy says PLATFORM)
 * Operating expenses    = salaries (payroll accrual) + expenses (accrual)
 *                         + gateway charges
 * Operating profit      = platform revenue − operating expenses
 *   The teacher's share is NOT subtracted again: it never was platform revenue.
 * Collection margin     = operating profit / eligible collections × 100
 *   (the founder's 15% target is measured on this)
 * Platform margin       = operating profit / platform revenue × 100
 * Target amount         = eligible collections × target bps
 */
import { applyBps, percentOf } from "@/lib/finance/money";

export const EXPENSE_GROUPS = [
  "SALARIES",
  "MARKETING",
  "GATEWAY",
  "HOSTING_SOFTWARE",
  "OPERATIONS",
  "SALES",
  "COUNSELLING",
  "OTHER",
] as const;

export type ExpenseGroup = (typeof EXPENSE_GROUPS)[number];

export const EXPENSE_GROUP_LABEL: Record<ExpenseGroup, string> = {
  SALARIES: "Employee salaries",
  MARKETING: "Marketing",
  GATEWAY: "Payment gateway charges",
  HOSTING_SOFTWARE: "Hosting & software",
  OPERATIONS: "Operations",
  SALES: "Sales",
  COUNSELLING: "Counselling",
  OTHER: "Other expenses",
};

export type ExpenseBreakdown = Record<ExpenseGroup, number>;

export function emptyExpenses(): ExpenseBreakdown {
  return Object.fromEntries(EXPENSE_GROUPS.map((g) => [g, 0])) as ExpenseBreakdown;
}

export type PnlInput = {
  grossFeesMinor: number;
  discountsMinor: number;
  refundsMinor: number;
  /** Captured payments − refunds (tax included as charged). */
  netCollectionsMinor: number;
  taxCollectedMinor: number;
  recognisedRevenueMinor: number;
  teacherShareMinor: number;
  platformShareMinor: number;
  /** Demo fees counted as platform revenue (0 when policy excludes them). */
  otherPlatformRevenueMinor: number;
  expenses: ExpenseBreakdown;
  targetBps: number;
};

export type Pnl = PnlInput & {
  /** Net collections excluding tax — the base for the 15% target. */
  eligibleCollectionsMinor: number;
  platformRevenueMinor: number;
  totalExpensesMinor: number;
  operatingProfitMinor: number;
  collectionMarginPct: number | null;
  platformMarginPct: number | null;
  target: TargetResult;
};

export type TargetResult = {
  targetBps: number;
  targetPct: number;
  targetAmountMinor: number;
  actualPct: number | null;
  actualProfitMinor: number;
  gapMinor: number;
  gapPts: number | null;
  /** null when there were no eligible collections — nothing to measure against. */
  achieved: boolean | null;
};

export function evaluateTarget(eligibleCollectionsMinor: number, operatingProfitMinor: number, targetBps: number): TargetResult {
  const targetAmountMinor = eligibleCollectionsMinor > 0 ? applyBps(eligibleCollectionsMinor, targetBps) : 0;
  const actualPct = percentOf(operatingProfitMinor, eligibleCollectionsMinor);
  const targetPct = targetBps / 100;
  return {
    targetBps,
    targetPct,
    targetAmountMinor,
    actualPct,
    actualProfitMinor: operatingProfitMinor,
    gapMinor: operatingProfitMinor - targetAmountMinor,
    gapPts: actualPct === null ? null : Math.round((actualPct - targetPct) * 100) / 100,
    achieved: eligibleCollectionsMinor > 0 ? operatingProfitMinor >= targetAmountMinor : null,
  };
}

export function computePnl(input: PnlInput): Pnl {
  const eligibleCollectionsMinor = input.netCollectionsMinor - input.taxCollectedMinor;
  const platformRevenueMinor = input.platformShareMinor + input.otherPlatformRevenueMinor;
  const totalExpensesMinor = EXPENSE_GROUPS.reduce((sum, g) => sum + input.expenses[g], 0);
  const operatingProfitMinor = platformRevenueMinor - totalExpensesMinor;
  return {
    ...input,
    eligibleCollectionsMinor,
    platformRevenueMinor,
    totalExpensesMinor,
    operatingProfitMinor,
    collectionMarginPct: percentOf(operatingProfitMinor, eligibleCollectionsMinor),
    platformMarginPct: percentOf(operatingProfitMinor, platformRevenueMinor),
    target: evaluateTarget(eligibleCollectionsMinor, operatingProfitMinor, input.targetBps),
  };
}

/** Budget utilisation for one line. */
export function budgetUtilisation(plannedMinor: number, actualMinor: number) {
  return {
    plannedMinor,
    actualMinor,
    remainingMinor: plannedMinor - actualMinor,
    utilisationPct: percentOf(actualMinor, plannedMinor),
    overBudgetMinor: Math.max(0, actualMinor - plannedMinor),
  };
}
