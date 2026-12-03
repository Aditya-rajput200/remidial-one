import "server-only";
import type { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { loadFacts } from "@/lib/finance/engine";
import { totalsFor } from "@/lib/finance/aggregate";
import { budgetUtilisation, EXPENSE_GROUP_LABEL, type ExpenseGroup } from "@/lib/finance/profit";
import { lastMonthKeys, monthKeyOf, monthRange, shiftMonthKey } from "@/lib/finance/periods";
import { targetBpsFor } from "@/lib/finance/policy";
import { percentOf } from "@/lib/finance/money";
import type { ForecastInput } from "@/lib/finance/forecast";
import type { budgetSchema } from "@/lib/finance/validation";

export const BUDGET_GROUPS = ["MARKETING", "SALARIES", "HOSTING_SOFTWARE", "OPERATIONS", "SALES", "COUNSELLING", "OTHER"] as const;

/** Budget vs actual for a month. Gateway charges are reported but not budgeted. */
export async function budgetVsActual(month: string) {
  const policy = await getFinancePolicy();
  const r = monthRange(month);
  const now = new Date();
  const [rows, facts] = await Promise.all([
    prisma.financeBudget.findMany({ where: { periodMonth: month } }),
    loadFacts(r.to.getTime() > now.getTime() ? now : r.to, policy),
  ]);
  const t = totalsFor(facts, r, { targetBps: targetBpsFor(month, policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment });
  const lines = BUDGET_GROUPS.map((group) => {
    const row = rows.find((b) => b.group === group);
    return {
      group,
      label: EXPENSE_GROUP_LABEL[group as ExpenseGroup],
      hasBudget: Boolean(row),
      notes: row?.notes ?? null,
      ...budgetUtilisation(row?.plannedMinor ?? 0, t.expenses[group as ExpenseGroup]),
    };
  });
  const planned = lines.reduce((s, l) => s + l.plannedMinor, 0);
  const actual = lines.reduce((s, l) => s + l.actualMinor, 0);
  return {
    month,
    lines,
    gatewayActualMinor: t.expenses.GATEWAY,
    totals: { plannedMinor: planned, actualMinor: actual, remainingMinor: planned - actual, utilisationPct: percentOf(actual, planned) },
  };
}

export async function saveBudget(actorId: string, input: z.infer<typeof budgetSchema>) {
  const before = await prisma.financeBudget.findMany({ where: { periodMonth: input.periodMonth } });
  await prisma.$transaction(
    input.lines.map((line) =>
      prisma.financeBudget.upsert({
        where: { periodMonth_group: { periodMonth: input.periodMonth, group: line.group } },
        create: { periodMonth: input.periodMonth, group: line.group, plannedMinor: line.plannedMinor, notes: line.notes, createdById: actorId },
        update: { plannedMinor: line.plannedMinor, notes: line.notes },
      }),
    ),
  );
  await recordAuditLog({ actorId, action: "finance.budget.save", resourceType: "FinanceBudget", resourceId: input.periodMonth, metadata: { before, after: input.lines } });
  return budgetVsActual(input.periodMonth);
}

/**
 * Forecast assumptions pre-filled from the last three COMPLETE months of
 * actuals. Every default is editable; the source of each is returned so the
 * screen can say where it came from.
 */
export async function forecastDefaults(): Promise<{ input: ForecastInput; basis: Record<string, string>; months: string[] }> {
  const policy = await getFinancePolicy();
  const now = new Date();
  const months = lastMonthKeys(4, now).slice(0, 3);
  const window = { from: monthRange(months[0]).from, to: monthRange(months[2]).to };
  const facts = await loadFacts(window.to, policy);
  const totals = months.map((m) => totalsFor(facts, monthRange(m), { targetBps: targetBpsFor(m, policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment }));
  const avg = (pick: (t: (typeof totals)[number]) => number) => Math.round(totals.reduce((s, t) => s + pick(t), 0) / totals.length);
  const inWindow = (d: Date) => d >= window.from && d < window.to;
  const sales = facts.sales.filter((s) => inWindow(s.at));
  const classEarnings = facts.earnings.filter((e) => inWindow(e.at) && e.kind === "CLASS_EARNING");
  const revenue = classEarnings.reduce((s, e) => s + e.revenueMinor, 0);
  const teacher = classEarnings.reduce((s, e) => s + e.teacherMinor, 0);
  const collections = totals.reduce((s, t) => s + t.netCollectionsMinor, 0);
  const gateway = totals.reduce((s, t) => s + t.expenses.GATEWAY, 0);

  const [leads, converted, employees, recurring, nextBudget, activeStudents] = await Promise.all([
    prisma.counsellingRequest.count({ where: { createdAt: { gte: window.from, lt: window.to }, leadType: { not: "TEACHER" } } }),
    prisma.counsellingRequest.count({ where: { createdAt: { gte: window.from, lt: window.to }, convertedStudentId: { not: null } } }),
    prisma.employee.aggregate({ where: { status: { not: "EXITED" } }, _sum: { baseSalaryMinor: true, variableSalaryMinor: true } }),
    prisma.businessExpense.findMany({ where: { recurrence: { not: "NONE" }, status: "POSTED", recurringTemplateId: null }, select: { amountMinor: true, taxMinor: true, recurrence: true } }),
    prisma.financeBudget.findUnique({ where: { periodMonth_group: { periodMonth: shiftMonthKey(monthKeyOf(now), 1), group: "MARKETING" } } }),
    prisma.studentPackage.groupBy({ by: ["studentId"], where: { status: "ACTIVE" } }),
  ]);
  const renewals = new Map<string, number>();
  for (const s of facts.sales) renewals.set(s.studentId, (renewals.get(s.studentId) ?? 0) + 1);
  const everPaid = renewals.size;
  const renewed = [...renewals.values()].filter((n) => n >= 2).length;
  const otherFixed = recurring.reduce((s, r) => s + (r.recurrence === "ANNUAL" ? Math.round((r.amountMinor + r.taxMinor) / 12) : r.amountMinor + r.taxMinor), 0);

  return {
    months,
    input: {
      expectedLeads: Math.round(leads / 3),
      conversionBps: leads ? Math.round((converted / leads) * 10_000) : 0,
      expectedNewStudents: null,
      activeStudents: activeStudents.length,
      renewalBps: everPaid ? Math.round((renewed / everPaid) * 10_000) : 0,
      avgPackageValueMinor: sales.length ? Math.round(sales.reduce((s, x) => s + x.finalMinor, 0) / sales.length) : 0,
      expectedCompletedClasses: Math.round(classEarnings.length / 3),
      avgRevenuePerClassMinor: classEarnings.length ? Math.round(revenue / classEarnings.length) : 0,
      teacherShareBps: revenue ? Math.round((teacher / revenue) * 10_000) : policy.referenceTeacherShareBps,
      marketingBudgetMinor: nextBudget?.plannedMinor ?? avg((t) => t.expenses.MARKETING),
      salariesMinor: (employees._sum.baseSalaryMinor ?? 0) + (employees._sum.variableSalaryMinor ?? 0),
      otherFixedMinor: otherFixed,
      gatewayBps: collections ? Math.min(1000, Math.round((gateway / collections) * 10_000)) : 0,
      targetBps: targetBpsFor(shiftMonthKey(monthKeyOf(now), 1), policy.profitTargets),
    },
    basis: {
      expectedLeads: "Average leads per month, last 3 complete months",
      conversionBps: "Leads converted to students ÷ leads, same window",
      activeStudents: "Students holding an active package today",
      renewalBps: "Students who bought 2+ packages ÷ students who ever bought one",
      avgPackageValueMinor: "Average final price of packages sold, last 3 months",
      expectedCompletedClasses: "Average completed (ledgered) classes per month",
      avgRevenuePerClassMinor: "Recognised revenue ÷ completed classes",
      teacherShareBps: "Teacher share ÷ recognised revenue (actual mix of share rates)",
      marketingBudgetMinor: nextBudget ? "Next month's marketing budget" : "Average monthly marketing spend",
      salariesMinor: "Monthly salary commitment of current employees",
      otherFixedMinor: "Monthly value of recurring expense templates",
      gatewayBps: "Gateway charges ÷ net collections",
      targetBps: "Profit target in force next month",
    },
  };
}
