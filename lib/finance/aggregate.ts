/**
 * Turns source-record facts into period totals. Pure — the DB loader
 * (./engine.ts) produces Facts, this sums them for any range, so every
 * dashboard number is a filter + sum over rows that can be listed.
 *
 * Date basis per line (docs/business-finance-analytics.md §4):
 * - collections / gateway fees: payment capture time
 * - gross fees, discounts, tax: package sale (activation) time
 * - refunds: refund processed time
 * - recognised revenue / teacher & platform share: TeacherEarning.earnedAt
 *   (class completion), reversals included (they are negative rows)
 * - expenses: expense date (accrual); VOID and planned rows never count
 * - salaries: payroll month, spread evenly over its days when a range covers
 *   only part of a month
 */
import { computePnl, emptyExpenses, type ExpenseBreakdown, type ExpenseGroup, type Pnl } from "@/lib/finance/profit";
import { daysInMonth, monthKeysInRange, parseMonthKey, type DateRange } from "@/lib/finance/periods";

export type CollectionFact = {
  paymentId: string;
  at: Date;
  amountMinor: number;
  kind: "PACKAGE" | "DEMO";
  studentId: string | null;
  studentPackageId: string | null;
};

export type SaleFact = {
  studentPackageId: string;
  at: Date;
  studentId: string;
  grossMinor: number;
  discountMinor: number;
  taxMinor: number;
  finalMinor: number;
  billingCycle: string | null;
  kind: string;
  name: string;
};

export type RefundFact = { paymentId: string; at: Date; amountMinor: number; kind: "PACKAGE" | "DEMO"; studentId: string | null };

export type GatewayFact = { paymentId: string; at: Date; feeMinor: number };

export type EarningFact = {
  id: string;
  at: Date;
  mentorId: string;
  bookingId: string | null;
  studentPackageId: string | null;
  kind: string;
  revenueMinor: number;
  teacherMinor: number;
  platformMinor: number;
  payoutId: string | null;
};

export type ExpenseFact = {
  id: string;
  /** "YYYY-MM-DD" accrual date. */
  dateKey: string;
  group: ExpenseGroup;
  categoryName: string;
  departmentName: string | null;
  campaignId: string | null;
  costMinor: number;
  paidMinor: number;
  paidDateKey: string | null;
  costBehaviour: "FIXED" | "VARIABLE";
  recurring: boolean;
};

export type SalaryFact = {
  id: string;
  month: string;
  payableMinor: number;
  paidMinor: number;
  paymentDateKey: string | null;
  departmentName: string | null;
};

export type PayoutFact = { id: string; mentorId: string; month: string; amountMinor: number; status: string; paidAt: Date | null };

export type Facts = {
  collections: CollectionFact[];
  sales: SaleFact[];
  refunds: RefundFact[];
  gateway: GatewayFact[];
  earnings: EarningFact[];
  expenses: ExpenseFact[];
  salaries: SalaryFact[];
  payouts: PayoutFact[];
};

type Range = Pick<DateRange, "from" | "to" | "fromKey" | "toKey">;

const within = (at: Date, r: Range) => at.getTime() >= r.from.getTime() && at.getTime() < r.to.getTime();
const withinKey = (key: string | null, r: Range) => key !== null && key >= r.fromKey && key <= r.toKey;
const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);

/** Share of a month's accrual falling inside the range (whole paise, half-up). */
export function monthShare(amountMinor: number, month: string, r: Range): number {
  const { y, m } = parseMonthKey(month);
  const total = daysInMonth(y, m);
  const first = `${month}-01`;
  const last = `${month}-${String(total).padStart(2, "0")}`;
  const start = r.fromKey > first ? r.fromKey : first;
  const end = r.toKey < last ? r.toKey : last;
  if (start > end) return 0;
  const overlap = Number(end.slice(8, 10)) - Number(start.slice(8, 10)) + 1;
  if (overlap === total) return amountMinor;
  return Math.floor((amountMinor * overlap * 2 + total) / (2 * total));
}

export type PeriodTotals = Pnl & {
  demoFeesMinor: number;
  packageCollectionsMinor: number;
  capturedPaymentsCount: number;
  payingStudents: number;
  refundsCount: number;
  salaryPaidMinor: number;
  expensesPaidMinor: number;
  payoutsPaidMinor: number;
  expensesByCategory: Record<string, number>;
  expensesByDepartment: Record<string, number>;
  fixedExpensesMinor: number;
  variableExpensesMinor: number;
};

export function totalsFor(facts: Facts, r: Range, opts: { targetBps: number; demoFeeTreatment: "PLATFORM" | "EXCLUDE" }): PeriodTotals {
  const collections = facts.collections.filter((c) => within(c.at, r));
  const refunds = facts.refunds.filter((x) => within(x.at, r));
  const sales = facts.sales.filter((s) => within(s.at, r));
  const earnings = facts.earnings.filter((e) => within(e.at, r));
  const expenses = facts.expenses.filter((e) => withinKey(e.dateKey, r));

  const collected = sum(collections, (c) => c.amountMinor);
  const refunded = sum(refunds, (x) => x.amountMinor);
  const demoCollected = sum(collections.filter((c) => c.kind === "DEMO"), (c) => c.amountMinor);
  const demoRefunded = sum(refunds.filter((x) => x.kind === "DEMO"), (x) => x.amountMinor);
  const demoFeesMinor = demoCollected - demoRefunded;

  const breakdown: ExpenseBreakdown = emptyExpenses();
  const byCategory: Record<string, number> = {};
  const byDepartment: Record<string, number> = {};
  let fixed = 0;
  for (const e of expenses) {
    breakdown[e.group] += e.costMinor;
    byCategory[e.categoryName] = (byCategory[e.categoryName] ?? 0) + e.costMinor;
    const dept = e.departmentName ?? "Unassigned";
    byDepartment[dept] = (byDepartment[dept] ?? 0) + e.costMinor;
    if (e.costBehaviour === "FIXED") fixed += e.costMinor;
  }
  breakdown.GATEWAY += sum(facts.gateway.filter((g) => within(g.at, r)), (g) => g.feeMinor);

  const months = new Set(monthKeysInRange(r));
  let salaryAccrued = 0;
  for (const s of facts.salaries) {
    if (!months.has(s.month)) continue;
    const share = monthShare(s.payableMinor, s.month, r);
    salaryAccrued += share;
    const dept = s.departmentName ?? "Unassigned";
    byDepartment[dept] = (byDepartment[dept] ?? 0) + share;
  }
  breakdown.SALARIES += salaryAccrued;
  byCategory["Employee salaries"] = (byCategory["Employee salaries"] ?? 0) + salaryAccrued;
  // Payroll is a fixed cost.
  fixed += salaryAccrued;

  const pnl = computePnl({
    grossFeesMinor: sum(sales, (s) => s.grossMinor),
    discountsMinor: sum(sales, (s) => s.discountMinor),
    refundsMinor: refunded,
    netCollectionsMinor: collected - refunded,
    taxCollectedMinor: sum(sales, (s) => s.taxMinor),
    recognisedRevenueMinor: sum(earnings, (e) => e.revenueMinor),
    teacherShareMinor: sum(earnings, (e) => e.teacherMinor),
    platformShareMinor: sum(earnings, (e) => e.platformMinor),
    otherPlatformRevenueMinor: opts.demoFeeTreatment === "PLATFORM" ? demoFeesMinor : 0,
    expenses: breakdown,
    targetBps: opts.targetBps,
  });

  const total = pnl.totalExpensesMinor;
  return {
    ...pnl,
    demoFeesMinor,
    packageCollectionsMinor: collected - demoCollected,
    capturedPaymentsCount: collections.length,
    payingStudents: new Set(collections.map((c) => c.studentId).filter(Boolean)).size,
    refundsCount: refunds.length,
    salaryPaidMinor: sum(facts.salaries.filter((s) => withinKey(s.paymentDateKey, r)), (s) => s.paidMinor),
    expensesPaidMinor: sum(facts.expenses.filter((e) => withinKey(e.paidDateKey, r)), (e) => e.paidMinor),
    payoutsPaidMinor: sum(facts.payouts.filter((p) => p.status === "PAID" && p.paidAt && within(p.paidAt, r)), (p) => p.amountMinor),
    expensesByCategory: byCategory,
    expensesByDepartment: byDepartment,
    fixedExpensesMinor: fixed,
    variableExpensesMinor: total - fixed,
  };
}

/** Balances as of an instant (cumulative, not period flows). */
export function balancesAt(facts: Facts, at: Date) {
  const upTo = (d: Date) => d.getTime() < at.getTime();
  const packageCollected = sum(facts.collections.filter((c) => c.kind === "PACKAGE" && upTo(c.at)), (c) => c.amountMinor);
  const packageRefunded = sum(facts.refunds.filter((x) => x.kind === "PACKAGE" && upTo(x.at)), (x) => x.amountMinor);
  const taxSold = sum(facts.sales.filter((s) => upTo(s.at)), (s) => s.taxMinor);
  const earned = facts.earnings.filter((e) => upTo(e.at));
  const recognised = sum(earned, (e) => e.revenueMinor);
  const teacherAccrued = sum(earned, (e) => e.teacherMinor);
  const payoutsPaid = sum(facts.payouts.filter((p) => p.status === "PAID" && p.paidAt && upTo(p.paidAt)), (p) => p.amountMinor);
  return {
    /** Prepaid money for classes not yet delivered (includes expired-but-unwritten-off credits). */
    deferredMinor: packageCollected - packageRefunded - taxSold - recognised,
    teacherAccruedMinor: teacherAccrued,
    teacherPaidMinor: payoutsPaid,
    teacherPendingMinor: teacherAccrued - payoutsPaid,
    unsettledEarningsMinor: sum(earned.filter((e) => !e.payoutId), (e) => e.teacherMinor),
  };
}
