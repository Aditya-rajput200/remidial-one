import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { PermissionKey } from "@/lib/auth/permissions";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { loadFacts } from "@/lib/finance/engine";
import { totalsFor, type PeriodTotals } from "@/lib/finance/aggregate";
import { targetBpsFor } from "@/lib/finance/policy";
import { dayKeyOf, dayKeysInRange, monthKeysInRange, monthLabel, monthRange, parseMonthKey, type DateRange } from "@/lib/finance/periods";
import { listPayments, buildRevenue } from "@/lib/finance/revenue";
import { teacherList, listPayouts } from "@/lib/finance/teachers";
import { listExpenses } from "@/lib/finance/expenses";
import { listPayroll } from "@/lib/finance/team";
import { marketingAnalytics } from "@/lib/finance/marketingService";
import { budgetVsActual } from "@/lib/finance/budgets";
import { studentAnalytics } from "@/lib/finance/students";
import { previousRange } from "@/lib/finance/periods";

export type ColType = "text" | "money" | "int" | "pct" | "date";
export type ReportColumn = { key: string; label: string; type: ColType };
export type ReportRow = Record<string, string | number | null>;
export type Report = {
  key: string;
  title: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  totals?: ReportRow;
  definitions: string[];
};

export const REPORTS: { key: string; title: string; group: string; permission: PermissionKey; description: string }[] = [
  { key: "pnl-monthly", title: "Monthly profit & loss", group: "Profitability", permission: "finance.read", description: "Collections, recognised revenue, platform revenue, expenses, profit and margins per month." },
  { key: "pnl-quarterly", title: "Quarterly profit & loss", group: "Profitability", permission: "finance.read", description: "The same P&L grouped by calendar quarter." },
  { key: "pnl-annual", title: "Annual profit & loss (FY)", group: "Profitability", permission: "finance.read", description: "The same P&L grouped by Indian financial year (Apr–Mar)." },
  { key: "target", title: "Target achievement", group: "Profitability", permission: "finance.read", description: "Margin on eligible collections vs the profit target, per month." },
  { key: "budget", title: "Budget vs actual", group: "Profitability", permission: "finance.read", description: "Planned vs actual spend per budget line, per month." },
  { key: "collections-daily", title: "Daily collections", group: "Revenue", permission: "finance.read", description: "Captured payments, refunds and net per day." },
  { key: "collections-monthly", title: "Monthly collections", group: "Revenue", permission: "finance.read", description: "Gross fees, discounts, refunds and net collections per month." },
  { key: "payments", title: "Payments", group: "Revenue", permission: "payments.read", description: "Every payment in the range with fee, discount, collected, status and refund." },
  { key: "recognised", title: "Recognised revenue & commission", group: "Revenue", permission: "finance.read", description: "Recognised revenue, teacher share and platform commission by product." },
  { key: "outstanding", title: "Outstanding payments", group: "Revenue", permission: "payments.read", description: "Packages awaiting payment right now." },
  { key: "teacher-earnings", title: "Teacher earnings", group: "Teachers", permission: "finance.read", description: "Per teacher: classes, hours, eligible revenue, 70% share, payouts and pending liability." },
  { key: "teacher-payouts", title: "Teacher payouts", group: "Teachers", permission: "finance.read", description: "Every payout record with status and transfer reference." },
  { key: "expenses", title: "Expense register", group: "Expenses", permission: "finance.read", description: "All expenses in the range (void ones flagged)." },
  { key: "expenses-category", title: "Expenses by category", group: "Expenses", permission: "finance.read", description: "Accrued expenses per category, salaries included." },
  { key: "expenses-department", title: "Expenses by department", group: "Expenses", permission: "finance.read", description: "Accrued expenses per department, salaries included." },
  { key: "payroll", title: "Salary report", group: "Expenses", permission: "payroll.read", description: "Payroll records per employee and month: payable, paid, pending." },
  { key: "marketing-campaigns", title: "Campaign performance", group: "Marketing", permission: "marketing.read", description: "Spend, leads, customers, CPL, CAC, ROAS and ROI per campaign." },
  { key: "marketing-channels", title: "Channel performance", group: "Marketing", permission: "marketing.read", description: "The same KPIs grouped by channel." },
  { key: "students", title: "Student report", group: "Students", permission: "finance.read", description: "Registrations, active, paying, retention and package distribution." },
];

const money = (key: string, label: string): ReportColumn => ({ key, label, type: "money" });
const int = (key: string, label: string): ReportColumn => ({ key, label, type: "int" });
const pct = (key: string, label: string): ReportColumn => ({ key, label, type: "pct" });
const text = (key: string, label: string): ReportColumn => ({ key, label, type: "text" });

const PNL_COLUMNS: ReportColumn[] = [
  text("period", "Period"),
  money("grossFees", "Gross fees"),
  money("discounts", "Discounts"),
  money("refunds", "Refunds"),
  money("netCollections", "Net collections"),
  money("tax", "Tax collected"),
  money("eligibleCollections", "Eligible collections"),
  money("recognised", "Recognised teaching revenue"),
  money("teacherShare", "Teacher share"),
  money("platformShare", "Platform commission"),
  money("otherPlatform", "Demo fees (platform)"),
  money("platformRevenue", "Platform revenue"),
  money("salaries", "Salaries"),
  money("marketing", "Marketing"),
  money("gateway", "Gateway charges"),
  money("hosting", "Hosting & software"),
  money("otherExpenses", "Other expenses"),
  money("totalExpenses", "Total operating expenses"),
  money("operatingProfit", "Operating profit"),
  pct("collectionMargin", "Margin on collections %"),
  pct("platformMargin", "Platform revenue margin %"),
  pct("targetPct", "Target %"),
  money("targetAmount", "Target profit"),
  text("achieved", "Target achieved"),
];

function pnlRow(period: string, t: PeriodTotals): ReportRow {
  return {
    period,
    grossFees: t.grossFeesMinor,
    discounts: t.discountsMinor,
    refunds: t.refundsMinor,
    netCollections: t.netCollectionsMinor,
    tax: t.taxCollectedMinor,
    eligibleCollections: t.eligibleCollectionsMinor,
    recognised: t.recognisedRevenueMinor,
    teacherShare: t.teacherShareMinor,
    platformShare: t.platformShareMinor,
    otherPlatform: t.otherPlatformRevenueMinor,
    platformRevenue: t.platformRevenueMinor,
    salaries: t.expenses.SALARIES,
    marketing: t.expenses.MARKETING,
    gateway: t.expenses.GATEWAY,
    hosting: t.expenses.HOSTING_SOFTWARE,
    otherExpenses: t.expenses.OPERATIONS + t.expenses.SALES + t.expenses.COUNSELLING + t.expenses.OTHER,
    totalExpenses: t.totalExpensesMinor,
    operatingProfit: t.operatingProfitMinor,
    collectionMargin: t.collectionMarginPct,
    platformMargin: t.platformMarginPct,
    targetPct: t.target.targetPct,
    targetAmount: t.target.targetAmountMinor,
    achieved: t.target.achieved === null ? "N/A" : t.target.achieved ? "Yes" : "No",
  };
}

const PNL_DEFS = [
  "Amounts in INR. Operating profit is before tax.",
  "Net collections = captured payments − refunds (cash basis). Eligible collections = net collections − tax.",
  "Recognised teaching revenue = revenue allocated to delivered classes (class-credit ledger), reversals included.",
  "Platform revenue = platform commission (default 30%) + demo fees when policy counts them. The teacher share is never subtracted twice.",
  "Operating profit = platform revenue − (salaries + marketing + gateway + all other expenses).",
  "Margin on collections = operating profit ÷ eligible collections × 100 (the profit target is measured on this).",
];

function groupMonths(range: DateRange, by: "month" | "quarter" | "fy"): { label: string; months: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const m of monthKeysInRange(range)) {
    const { y, m: mm } = parseMonthKey(m);
    const label =
      by === "month" ? monthLabel(m) : by === "quarter" ? `Q${Math.floor((mm - 1) / 3) + 1} ${y}` : `FY ${mm >= 4 ? y : y - 1}–${String(((mm >= 4 ? y : y - 1) + 1) % 100).padStart(2, "0")}`;
    groups.set(label, [...(groups.get(label) ?? []), m]);
  }
  return [...groups.entries()].map(([label, months]) => ({ label, months }));
}

export async function buildReport(key: string, range: DateRange): Promise<Report> {
  const meta = REPORTS.find((r) => r.key === key);
  if (!meta) throw new RangeError(`Unknown report: ${key}`);
  const policy = await getFinancePolicy();
  const now = new Date();
  const title = meta.title;

  if (key.startsWith("pnl-") || key === "target") {
    const facts = await loadFacts(range.to.getTime() > now.getTime() ? now : range.to, policy);
    const by = key === "pnl-quarterly" ? "quarter" : key === "pnl-annual" ? "fy" : "month";
    const rows = groupMonths(range, by).map(({ label, months }) => {
      const r = { from: monthRange(months[0]).from, to: monthRange(months[months.length - 1]).to, fromKey: `${months[0]}-01`, toKey: monthRange(months[months.length - 1]).toKey };
      // Clip to the selected range so a partial first/last month isn't overstated.
      const clipped = {
        from: r.from < range.from ? range.from : r.from,
        to: r.to > range.to ? range.to : r.to,
        fromKey: r.fromKey < range.fromKey ? range.fromKey : r.fromKey,
        toKey: r.toKey > range.toKey ? range.toKey : r.toKey,
      };
      return pnlRow(label, totalsFor(facts, clipped, { targetBps: targetBpsFor(months[months.length - 1], policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment }));
    });
    const total = pnlRow("Total", totalsFor(facts, range, { targetBps: targetBpsFor(monthKeysInRange(range).at(-1)!, policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment }));
    if (key === "target") {
      const cols = ["period", "eligibleCollections", "operatingProfit", "collectionMargin", "targetPct", "targetAmount", "achieved"];
      return {
        key,
        title,
        columns: [...PNL_COLUMNS.filter((c) => cols.includes(c.key)), money("gap", "Gap to target")],
        rows: rows.map((r) => ({ ...r, gap: (r.operatingProfit as number) - (r.targetAmount as number) })),
        totals: { ...total, gap: (total.operatingProfit as number) - (total.targetAmount as number) },
        definitions: PNL_DEFS,
      };
    }
    return { key, title, columns: PNL_COLUMNS, rows, totals: total, definitions: PNL_DEFS };
  }

  switch (key) {
    case "budget": {
      const months = monthKeysInRange(range);
      const rows: ReportRow[] = [];
      for (const m of months) {
        const b = await budgetVsActual(m);
        for (const l of b.lines) rows.push({ month: monthLabel(m), line: l.label, planned: l.plannedMinor, actual: l.actualMinor, remaining: l.remainingMinor, utilisation: l.utilisationPct, over: l.overBudgetMinor });
      }
      return {
        key,
        title,
        columns: [text("month", "Month"), text("line", "Budget line"), money("planned", "Planned"), money("actual", "Actual"), money("remaining", "Remaining"), pct("utilisation", "Utilisation %"), money("over", "Over budget")],
        rows,
        definitions: ["Actuals are accrued expenses (salaries from payroll). Gateway charges are not budgeted."],
      };
    }
    case "collections-daily": {
      const facts = await loadFacts(range.to.getTime() > now.getTime() ? now : range.to, policy);
      const days = new Map(dayKeysInRange(range).map((d) => [d, { day: d, payments: 0, collected: 0, refunded: 0 }]));
      for (const c of facts.collections) {
        const d = days.get(dayKeyOf(c.at));
        if (d) {
          d.payments += 1;
          d.collected += c.amountMinor;
        }
      }
      for (const r of facts.refunds) {
        const d = days.get(dayKeyOf(r.at));
        if (d) d.refunded += r.amountMinor;
      }
      const rows = [...days.values()].map((d) => ({ ...d, net: d.collected - d.refunded }));
      return {
        key,
        title,
        columns: [{ key: "day", label: "Date", type: "date" }, int("payments", "Payments"), money("collected", "Collected"), money("refunded", "Refunded"), money("net", "Net")],
        rows,
        totals: { day: "Total", payments: rows.reduce((s, r) => s + r.payments, 0), collected: rows.reduce((s, r) => s + r.collected, 0), refunded: rows.reduce((s, r) => s + r.refunded, 0), net: rows.reduce((s, r) => s + r.net, 0) },
        definitions: ["Dates are Asia/Kolkata. Collected = captured payments; net = collected − refunds processed that day."],
      };
    }
    case "collections-monthly": {
      const r = await buildReport("pnl-monthly", range);
      const keep = ["period", "grossFees", "discounts", "refunds", "netCollections", "tax"];
      return { ...r, key, title, columns: r.columns.filter((c) => keep.includes(c.key)), definitions: PNL_DEFS.slice(0, 2) };
    }
    case "payments": {
      const page = await listPayments(range, { page: 1, pageSize: 5000, sort: "date", dir: "asc" });
      return {
        key,
        title,
        columns: [
          text("id", "Payment ID"),
          { key: "date", label: "Date", type: "date" },
          text("student", "Student"),
          text("parent", "Parent / payer"),
          text("item", "Package"),
          money("originalFeeMinor", "Original fee"),
          money("discountMinor", "Discount"),
          money("finalMinor", "Final amount"),
          money("collectedMinor", "Collected"),
          text("method", "Method"),
          text("gatewayRef", "Gateway reference"),
          text("status", "Status"),
          money("refundedMinor", "Refunded"),
          text("refundStatus", "Refund"),
        ],
        rows: page.rows.map((r) => ({ ...r, date: r.date.slice(0, 10) })) as unknown as ReportRow[],
        definitions: ["Every Payment row created in the range, any status. Collected is non-zero only for captured payments."],
      };
    }
    case "recognised": {
      const rev = await buildRevenue(range, previousRange(range));
      return {
        key,
        title,
        columns: [text("label", "Product"), int("classes", "Classes"), money("recognisedMinor", "Recognised revenue"), money("teacherMinor", "Teacher share"), money("platformMinor", "Platform commission")],
        rows: rev.byProduct as unknown as ReportRow[],
        totals: { label: "Total", classes: rev.byProduct.reduce((s, r) => s + r.classes, 0), recognisedMinor: rev.breakdown.recognisedMinor, teacherMinor: rev.breakdown.teacherMinor, platformMinor: rev.breakdown.platformMinor },
        definitions: ["From TeacherEarning rows dated in the range (class completion); reversals are negative and included."],
      };
    }
    case "outstanding": {
      const lots = await prisma.studentPackage.findMany({
        where: { status: "AWAITING_PAYMENT" },
        orderBy: { paymentDueDate: "asc" },
        select: { id: true, name: true, priceMinor: true, paymentDueDate: true, createdAt: true, student: { select: { studentCode: true, user: { select: { name: true } } } } },
      });
      return {
        key,
        title,
        columns: [text("student", "Student"), text("package", "Package"), money("amount", "Amount due"), { key: "due", label: "Due date", type: "date" }, { key: "created", label: "Requested", type: "date" }],
        rows: lots.map((l) => ({ student: `${l.student.user.name} · ${l.student.studentCode}`, package: l.name, amount: l.priceMinor, due: l.paymentDueDate?.toISOString().slice(0, 10) ?? null, created: l.createdAt.toISOString().slice(0, 10) })),
        totals: { student: "Total", amount: lots.reduce((s, l) => s + l.priceMinor, 0) },
        definitions: ["Packages in AWAITING_PAYMENT right now (not limited to the range)."],
      };
    }
    case "teacher-earnings": {
      const t = await teacherList(range);
      return {
        key,
        title,
        columns: [
          text("teacherCode", "Teacher ID"),
          text("name", "Teacher"),
          int("assignedStudents", "Assigned students"),
          int("activeStudents", "Active students"),
          int("scheduled", "Scheduled"),
          int("completed", "Completed"),
          int("cancelled", "Cancelled"),
          int("noShows", "No-shows"),
          { key: "teachingHours", label: "Hours", type: "int" },
          money("eligibleRevenueMinor", "Eligible revenue"),
          money("teacherEarningsMinor", "Teacher earnings"),
          money("platformShareMinor", "Platform share"),
          money("payoutsPaidMinor", "Paid in range"),
          money("pendingPayoutMinor", "Pending (to date)"),
        ],
        rows: t.rows as unknown as ReportRow[],
        totals: { name: "Total", ...t.totals } as unknown as ReportRow,
        definitions: ["Earnings from the class-credit ledger; pending = all earnings to date − all PAID payouts."],
      };
    }
    case "teacher-payouts": {
      const rows = await listPayouts({});
      return {
        key,
        title,
        columns: [text("number", "Payout"), text("teacher", "Teacher"), text("periodMonth", "Month"), money("accruedMinor", "Accrued"), money("adjustmentMinor", "Adjustment"), money("amountMinor", "Amount"), text("status", "Status"), text("reference", "Reference"), { key: "paidAt", label: "Paid on", type: "date" }],
        rows: rows.map((r) => ({ ...r, paidAt: r.paidAt?.slice(0, 10) ?? null })) as unknown as ReportRow[],
        definitions: ["All payout records (not limited to the range)."],
      };
    }
    case "expenses": {
      const list = await listExpenses({ fromKey: range.fromKey, toKey: range.toKey, page: 1, pageSize: 5000 });
      return {
        key,
        title,
        columns: [text("number", "Expense"), { key: "expenseDate", label: "Date", type: "date" }, text("title", "Title"), text("categoryName", "Category"), text("departmentName", "Department"), text("vendor", "Vendor"), money("amountMinor", "Amount"), money("taxMinor", "Tax"), money("paidMinor", "Paid"), text("paymentStatus", "Payment"), text("recurrence", "Recurrence"), text("status", "Status"), text("voidReason", "Void reason")],
        rows: list.rows as unknown as ReportRow[],
        totals: { number: "Total (posted)", amountMinor: list.sums.amountMinor, taxMinor: list.sums.taxMinor, paidMinor: list.sums.paidMinor },
        definitions: ["Void expenses are listed for the audit trail but excluded from totals and every dashboard figure."],
      };
    }
    case "expenses-category":
    case "expenses-department": {
      const facts = await loadFacts(range.to.getTime() > now.getTime() ? now : range.to, policy);
      const t = totalsFor(facts, range, { targetBps: 1500, demoFeeTreatment: policy.demoFeeTreatment });
      const source = key === "expenses-category" ? t.expensesByCategory : t.expensesByDepartment;
      if (key === "expenses-category" && t.expenses.GATEWAY) source["Payment gateway charges (incl. Razorpay fees)"] = t.expenses.GATEWAY;
      const rows = Object.entries(source).map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
      return {
        key,
        title,
        columns: [text("label", key === "expenses-category" ? "Category" : "Department"), money("amount", "Accrued")],
        rows,
        totals: { label: "Total", amount: rows.reduce((s, r) => s + r.amount, 0) },
        definitions: ["Accrual basis: expenses by expense date, salaries by payroll month."],
      };
    }
    case "payroll": {
      const months = new Set(monthKeysInRange(range));
      const rows = (await listPayroll(null)).filter((r) => months.has(r.payrollMonth));
      return {
        key,
        title,
        columns: [text("payrollMonth", "Month"), text("employeeCode", "Employee ID"), text("employeeName", "Employee"), text("departmentName", "Department"), money("baseMinor", "Base"), money("incentiveMinor", "Incentive"), money("deductionMinor", "Deduction"), money("payableMinor", "Payable"), money("paidMinor", "Paid"), money("pendingMinor", "Pending"), text("status", "Status"), { key: "paymentDate", label: "Paid on", type: "date" }],
        rows: rows as unknown as ReportRow[],
        totals: { payrollMonth: "Total", payableMinor: rows.reduce((s, r) => s + (r.status === "VOID" ? 0 : r.payableMinor), 0), paidMinor: rows.reduce((s, r) => s + r.paidMinor, 0), pendingMinor: rows.reduce((s, r) => s + r.pendingMinor, 0) },
        definitions: ["Confidential: salary data. Void records are listed but excluded from totals."],
      };
    }
    case "marketing-campaigns":
    case "marketing-channels": {
      const m = await marketingAnalytics(range);
      const cols: ReportColumn[] = [
        money("spendMinor", "Spend"),
        int("leads", "Leads"),
        int("qualifiedLeads", "Qualified"),
        int("demosBooked", "Demos booked"),
        int("demosCompleted", "Demos done"),
        int("newPayingCustomers", "New customers"),
        money("attributedRevenueMinor", "Attributed revenue"),
        money("cplMinor", "CPL"),
        money("cacMinor", "CAC"),
        { key: "roas", label: "ROAS (×)", type: "int" },
        pct("roiPct", "ROI %"),
      ];
      return key === "marketing-campaigns"
        ? { key, title, columns: [text("name", "Campaign"), text("channelLabel", "Channel"), text("dataBasis", "Data basis"), ...cols], rows: m.campaigns as unknown as ReportRow[], totals: { name: "Total", ...m.totals } as unknown as ReportRow, definitions: Object.values(m.definitions) }
        : { key, title, columns: [text("label", "Channel"), ...cols], rows: m.channels as unknown as ReportRow[], totals: { label: "Total", ...m.totals } as unknown as ReportRow, definitions: Object.values(m.definitions) };
    }
    case "students": {
      const s = await studentAnalytics(range, previousRange(range), {}, policy);
      const rows: ReportRow[] = [
        { metric: "Registered students", value: s.kpis.registered.current },
        { metric: "New students in range", value: s.kpis.newStudents.current },
        { metric: "Active students in range", value: s.kpis.active.current },
        { metric: "Paying students in range", value: s.kpis.paying.current },
        { metric: "Inactive (no class in 30 days)", value: s.kpis.inactive },
        { metric: "Package renewal rate %", value: s.retention.renewalRatePct },
        { metric: "Churn %", value: s.retention.churnPct },
        { metric: "New-student retention %", value: s.retention.newStudentRetentionPct },
        ...s.breakdowns.package.map((p) => ({ metric: `Package: ${p.label}`, value: p.value })),
        ...s.breakdowns.grade.map((p) => ({ metric: `Grade: ${p.label}`, value: p.value })),
      ];
      return { key, title, columns: [text("metric", "Metric"), { key: "value", label: "Value", type: "int" }], rows, definitions: ["Active = ≥1 completed class in the range. Churn = active last period but not this period."] };
    }
  }
  throw new RangeError(`Unknown report: ${key}`);
}
