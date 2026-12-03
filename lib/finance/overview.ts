import "server-only";
import { prisma } from "@/lib/db/prisma";
import { compare, type Comparison, type Polarity } from "@/lib/finance/growth";
import { balancesAt, totalsFor, type Facts, type PeriodTotals } from "@/lib/finance/aggregate";
import { loadFacts } from "@/lib/finance/engine";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { ACCOUNTING_BASIS, targetBpsFor, type FinancePolicy } from "@/lib/finance/policy";
import { lastMonthKeys, monthKeyOf, monthKeysInRange, monthLabel, monthRange, type DateRange } from "@/lib/finance/periods";
import { evaluateAlerts } from "@/lib/finance/alerts";
import { studentKpis } from "@/lib/finance/students";
import { EXPENSE_GROUP_LABEL } from "@/lib/finance/profit";

export type Kpi = {
  key: string;
  label: string;
  unit: "money" | "count" | "pct";
  group: "students" | "revenue" | "costs" | "profit";
  value: number | null;
  comparison: Comparison | null;
  /** Formula / definition shown in the tooltip. */
  formula: string;
  /** Where the number comes from, for traceability. */
  source: string;
  href?: string;
  /** "balance" values are as-of the range end, not a flow over the range. */
  basis?: "flow" | "balance" | "current";
};

const kpi = (
  key: string,
  label: string,
  unit: Kpi["unit"],
  group: Kpi["group"],
  current: number | null,
  previous: number | null,
  polarity: Polarity,
  formula: string,
  source: string,
  href?: string,
  basis: Kpi["basis"] = "flow",
): Kpi => ({
  key,
  label,
  unit,
  group,
  value: current,
  comparison: current !== null && previous !== null ? compare(current, previous, polarity) : null,
  formula,
  source,
  href,
  basis,
});

export function targetBpsForRange(range: DateRange, policy: FinancePolicy): number {
  return targetBpsFor(monthKeyOf(new Date(range.to.getTime() - 1)), policy.profitTargets);
}

export function periodTotals(facts: Facts, range: DateRange, policy: FinancePolicy): PeriodTotals {
  return totalsFor(facts, range, { targetBps: targetBpsForRange(range, policy), demoFeeTreatment: policy.demoFeeTreatment });
}

async function reconciliationCounts() {
  try {
    const [open, critical] = await Promise.all([
      prisma.reconciliationIssue.count({ where: { status: "OPEN" } }),
      prisma.reconciliationIssue.count({ where: { status: "OPEN", severity: "CRITICAL" } }),
    ]);
    return { open, critical };
  } catch {
    return { open: 0, critical: 0 };
  }
}

async function budgetFor(months: string[], group: "MARKETING"): Promise<number | null> {
  const rows = await prisma.financeBudget.findMany({ where: { periodMonth: { in: months }, group }, select: { plannedMinor: true } });
  return rows.length ? rows.reduce((s, r) => s + r.plannedMinor, 0) : null;
}

export async function buildOverview(range: DateRange, previous: DateRange) {
  const policy = await getFinancePolicy();
  const now = new Date();
  const facts = await loadFacts(range.to.getTime() > now.getTime() ? now : range.to, policy);
  const cur = periodTotals(facts, range, policy);
  const prev = periodTotals(facts, previous, policy);
  const asOf = range.to.getTime() < now.getTime() ? range.to : now;
  const bal = balancesAt(facts, asOf);
  const balPrev = balancesAt(facts, previous.to);

  const [students, recon, marketingBudget, salaryCommitment] = await Promise.all([
    studentKpis(range, previous, policy),
    reconciliationCounts(),
    budgetFor(monthKeysInRange(range), "MARKETING"),
    prisma.employee.aggregate({ where: { status: { not: "EXITED" } }, _sum: { baseSalaryMinor: true, variableSalaryMinor: true } }),
  ]);
  const monthStart = monthRange(monthKeyOf(now)).from;
  const stale = facts.earnings.filter((e) => !e.payoutId && e.at.getTime() < monthStart.getTime()).reduce((s, e) => s + e.teacherMinor, 0);

  const otherOps = cur.totalExpensesMinor - cur.expenses.SALARIES - cur.expenses.MARKETING - cur.expenses.GATEWAY;
  const otherOpsPrev = prev.totalExpensesMinor - prev.expenses.SALARIES - prev.expenses.MARKETING - prev.expenses.GATEWAY;

  const kpis: Kpi[] = [
    // Students
    kpi("registered", "Registered students", "count", "students", students.registered.current, students.registered.previous, "up-good", "Student profiles created up to the range end.", "StudentProfile", "/admin/finance/students", "balance"),
    kpi("activeStudents", "Active students", "count", "students", students.active.current, students.active.previous, "up-good", "Students with at least one completed class in the range.", "Booking (COMPLETED)", "/admin/finance/students"),
    kpi("newStudents", "New students", "count", "students", students.newStudents.current, students.newStudents.previous, "up-good", "Student profiles created in the range.", "StudentProfile.createdAt", "/admin/finance/students"),
    kpi("payingStudents", "Paying students", "count", "students", students.paying.current, students.paying.previous, "up-good", "Students with a captured package payment in the range.", "Payment (captured)", "/admin/finance/revenue"),
    kpi("pendingPayments", "Pending payments", "count", "students", students.pendingPayments, null, "up-bad", "Students with a package awaiting payment right now.", "StudentPackage AWAITING_PAYMENT", "/admin/payments", "current"),
    kpi("exhausted", "Credits exhausted", "count", "students", students.exhaustedCredits, null, "up-bad", "Students whose packages are all used up, with no active package.", "StudentPackage EXHAUSTED", "/admin/finance/students", "current"),
    kpi("expiring", "Package expiring soon", "count", "students", students.approachingExpiry, null, "up-bad", `Active packages ending within ${policy.expiryWarningDays} days.`, "StudentPackage.validUntil", "/admin/finance/students", "current"),
    kpi("inactive", "Inactive students", "count", "students", students.inactive, null, "up-bad", "Registered students with no completed class in the 30 days to the range end.", "Booking", "/admin/finance/students", "current"),
    // Revenue
    kpi("grossFees", "Gross fees", "money", "revenue", cur.grossFeesMinor, prev.grossFeesMinor, "up-good", "List price of packages sold (activated) in the range, before discounts, excluding tax.", "StudentPackage.basePriceMinor", "/admin/finance/revenue"),
    kpi("discounts", "Discounts", "money", "revenue", cur.discountsMinor, prev.discountsMinor, "neutral", "Cycle + promo discounts on packages sold in the range.", "StudentPackage discount columns", "/admin/finance/revenue"),
    kpi("refunds", "Refunds", "money", "revenue", cur.refundsMinor, prev.refundsMinor, "up-bad", "Refunds processed in the range.", "PaymentRefund (PROCESSED)", "/admin/finance/revenue"),
    kpi("netCollections", "Net collections", "money", "revenue", cur.netCollectionsMinor, prev.netCollectionsMinor, "up-good", "Captured payments − refunds in the range (cash basis, tax included as charged).", "Payment + PaymentRefund", "/admin/finance/revenue"),
    kpi("recognised", "Recognised teaching revenue", "money", "revenue", cur.recognisedRevenueMinor, prev.recognisedRevenueMinor, "up-good", "Revenue allocated to classes delivered in the range (reversals included).", "TeacherEarning.revenueMinor", "/admin/finance/revenue"),
    kpi("deferred", "Unearned (deferred) balance", "money", "revenue", bal.deferredMinor, balPrev.deferredMinor, "neutral", "Package money collected for classes not yet delivered: package collections − refunds − tax − recognised revenue, as of the range end.", "Payment, PaymentRefund, TeacherEarning", "/admin/finance/revenue", "balance"),
    kpi("teacherEarnings", "Teacher earnings", "money", "revenue", cur.teacherShareMinor, prev.teacherShareMinor, "neutral", "Teachers' share of recognised revenue (each class snapshots its own share, default 70%).", "TeacherEarning.teacherAmountMinor", "/admin/finance/teachers"),
    kpi("payoutsPaid", "Teacher payouts completed", "money", "revenue", cur.payoutsPaidMinor, prev.payoutsPaidMinor, "neutral", "Payouts marked PAID in the range (cash settlement, not an expense).", "TeacherPayout PAID", "/admin/finance/teachers"),
    kpi("payoutsPending", "Teacher payouts pending", "money", "revenue", bal.teacherPendingMinor, balPrev.teacherPendingMinor, "up-bad", "Teacher earnings accrued − payouts paid, as of the range end.", "TeacherEarning − TeacherPayout", "/admin/finance/teachers", "balance"),
    kpi("platformCommission", "Platform commission", "money", "revenue", cur.platformShareMinor, prev.platformShareMinor, "up-good", "RemedialOne's share of recognised teaching revenue (default 30%).", "TeacherEarning.platformAmountMinor", "/admin/finance/profitability"),
    // Costs
    kpi("gateway", "Payment gateway charges", "money", "costs", cur.expenses.GATEWAY, prev.expenses.GATEWAY, "neutral", "Razorpay fees reported on captured payments + gateway expenses entered by hand.", "Payment.rawPayload fee + BusinessExpense", "/admin/finance/expenses"),
    kpi("marketing", "Marketing expenditure", "money", "costs", cur.expenses.MARKETING, prev.expenses.MARKETING, "neutral", "Expenses in marketing categories (campaign spend included once).", "BusinessExpense", "/admin/finance/marketing"),
    kpi("salaries", "Employee salaries", "money", "costs", cur.expenses.SALARIES, prev.expenses.SALARIES, "neutral", "Payroll payable for the months in the range (spread by day for part-months).", "SalaryRecord", "/admin/finance/team"),
    kpi("otherOps", "Other operating expenses", "money", "costs", otherOps, otherOpsPrev, "neutral", "All other expense categories (hosting, software, operations, sales, counselling, other).", "BusinessExpense", "/admin/finance/expenses"),
    kpi("totalOpex", "Total operating expenses", "money", "costs", cur.totalExpensesMinor, prev.totalExpensesMinor, "neutral", "Salaries + marketing + gateway + all other expenses.", "SalaryRecord + BusinessExpense + gateway fees", "/admin/finance/expenses"),
    // Profit
    kpi("platformRevenue", "Platform revenue", "money", "profit", cur.platformRevenueMinor, prev.platformRevenueMinor, "up-good", policy.demoFeeTreatment === "PLATFORM" ? "Platform commission + net demo fees." : "Platform commission.", "TeacherEarning + demo Payments", "/admin/finance/profitability"),
    kpi("operatingProfit", "Operating profit", "money", "profit", cur.operatingProfitMinor, prev.operatingProfitMinor, "up-good", "Platform revenue − operating expenses. The teacher share is not subtracted again.", "Profit engine", "/admin/finance/profitability"),
    kpi("collectionMargin", "Profit margin (on collections)", "pct", "profit", cur.collectionMarginPct, prev.collectionMarginPct, "up-good", "Operating profit ÷ eligible collections (net collections excl. tax) × 100. The 15% target is measured on this.", "Profit engine", "/admin/finance/profitability"),
    kpi("platformMargin", "Platform revenue margin", "pct", "profit", cur.platformMarginPct, prev.platformMarginPct, "up-good", "Operating profit ÷ platform revenue × 100.", "Profit engine", "/admin/finance/profitability"),
  ];

  const alerts = evaluateAlerts({
    monthLabel: range.label,
    operatingProfitMinor: cur.operatingProfitMinor,
    collectionMarginPct: cur.collectionMarginPct,
    targetPct: cur.target.targetPct,
    eligibleCollectionsMinor: cur.eligibleCollectionsMinor,
    marketingBudgetMinor: marketingBudget,
    marketingActualMinor: cur.expenses.MARKETING,
    salaryCommitmentMinor: (salaryCommitment._sum.baseSalaryMinor ?? 0) + (salaryCommitment._sum.variableSalaryMinor ?? 0),
    salaryLimitMinor: policy.salaryCommitmentLimitMinor,
    expensesGrowthPct: compare(cur.totalExpensesMinor, prev.totalExpensesMinor).pct,
    platformRevenueGrowthPct: compare(cur.platformRevenueMinor, prev.platformRevenueMinor).pct,
    unsettledEarningsMinor: bal.unsettledEarningsMinor,
    staleUnsettledEarningsMinor: stale,
    openReconciliationIssues: recon.open,
    criticalReconciliationIssues: recon.critical,
  });

  return {
    range: serializeRange(range),
    previous: serializeRange(previous),
    accountingBasis: ACCOUNTING_BASIS,
    kpis,
    target: cur.target,
    split: {
      recognisedMinor: cur.recognisedRevenueMinor,
      teacherMinor: cur.teacherShareMinor,
      platformMinor: cur.platformShareMinor,
      demoFeesMinor: cur.demoFeesMinor,
      demoFeeTreatment: policy.demoFeeTreatment,
    },
    expenseMix: Object.entries(cur.expenses)
      .filter(([, v]) => v !== 0)
      .map(([group, value]) => ({ group, label: EXPENSE_GROUP_LABEL[group as keyof typeof EXPENSE_GROUP_LABEL], value })),
    alerts,
  };
}

export function serializeRange(r: DateRange) {
  return { preset: r.preset, label: r.label, from: r.from.toISOString(), to: r.to.toISOString(), fromKey: r.fromKey, toKey: r.toKey, days: r.days };
}

const TREND_METRICS = [
  { key: "newStudents", label: "New students", unit: "count", polarity: "up-good" },
  { key: "payingStudents", label: "Paying students", unit: "count", polarity: "up-good" },
  { key: "netCollections", label: "Net collections", unit: "money", polarity: "up-good" },
  { key: "platformRevenue", label: "Platform revenue", unit: "money", polarity: "up-good" },
  { key: "teacherPayouts", label: "Teacher payouts", unit: "money", polarity: "neutral" },
  { key: "marketing", label: "Marketing expenses", unit: "money", polarity: "neutral" },
  { key: "salaries", label: "Salary expenses", unit: "money", polarity: "neutral" },
  { key: "opex", label: "Operating expenses", unit: "money", polarity: "neutral" },
  { key: "operatingProfit", label: "Operating profit", unit: "money", polarity: "up-good" },
] as const;

/** Month-by-month series (actuals only) + the current-vs-previous month table. */
export async function buildTrends(months: number) {
  const policy = await getFinancePolicy();
  const now = new Date();
  const keys = lastMonthKeys(months, now);
  const facts = await loadFacts(now, policy);
  const firstActivity = earliestActivity(facts);
  const series = await Promise.all(
    keys.map(async (key) => {
      const r = monthRange(key);
      const t = totalsFor(facts, r, { targetBps: targetBpsFor(key, policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment });
      const [newStudents, totalStudents] = await Promise.all([
        prisma.studentProfile.count({ where: { createdAt: { gte: r.from, lt: r.to } } }),
        prisma.studentProfile.count({ where: { createdAt: { lt: r.to } } }),
      ]);
      return {
        month: key,
        label: monthLabel(key),
        /** No financial record exists before this month — shown as "no data", never as zero growth. */
        hasData: firstActivity !== null && key >= firstActivity,
        newStudents,
        totalStudents,
        payingStudents: t.payingStudents,
        netCollections: t.netCollectionsMinor,
        recognised: t.recognisedRevenueMinor,
        teacherShare: t.teacherShareMinor,
        platformShare: t.platformShareMinor,
        platformRevenue: t.platformRevenueMinor,
        teacherPayouts: t.payoutsPaidMinor,
        marketing: t.expenses.MARKETING,
        salaries: t.expenses.SALARIES,
        opex: t.totalExpensesMinor,
        operatingProfit: t.operatingProfitMinor,
        collectionMarginPct: t.collectionMarginPct,
        targetPct: t.target.targetPct,
        expensesByDepartment: t.expensesByDepartment,
      };
    }),
  );
  const current = series[series.length - 1];
  const prior = series[series.length - 2];
  const table = TREND_METRICS.map((m) => {
    const c = current[m.key];
    const p = prior ? prior[m.key] : 0;
    return { key: m.key, metric: m.label, unit: m.unit, ...compare(c, p, m.polarity) };
  });
  return { months: keys, series, table, currentMonth: current.label, previousMonth: prior?.label ?? null };
}

function earliestActivity(facts: Facts): string | null {
  const stamps = [
    ...facts.collections.map((c) => c.at.getTime()),
    ...facts.earnings.map((e) => e.at.getTime()),
  ];
  const keys = [...facts.expenses.map((e) => e.dateKey.slice(0, 7)), ...facts.salaries.map((s) => s.month)];
  if (stamps.length) keys.push(monthKeyOf(new Date(Math.min(...stamps))));
  return keys.length ? keys.sort()[0] : null;
}
