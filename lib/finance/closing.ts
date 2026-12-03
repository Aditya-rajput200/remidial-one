import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { FinanceNotFoundError, FinanceValidationError } from "@/lib/finance/errors";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { loadFacts, CAPTURED_STATUSES } from "@/lib/finance/engine";
import { balancesAt, totalsFor } from "@/lib/finance/aggregate";
import { targetBpsFor } from "@/lib/finance/policy";
import { isMonthKey, keyToDateColumn, lastMonthKeys, monthKeyOf, monthLabel, monthRange } from "@/lib/finance/periods";
import { runReconciliation } from "@/lib/finance/reconciliation";

/**
 * Month-end close. Closing stores a snapshot of the month's P&L; while the
 * month is CLOSED every finance write dated in it is refused
 * (lib/finance/periodLock.ts). Reopening needs finance.close and a reason.
 * firstSnapshot is written once and never overwritten; lastSnapshot is the
 * latest close. The live figures are always shown next to the snapshot, so a
 * later source change (e.g. a late refund) is visible as a difference, never
 * silently rewritten into the closed report.
 */
export const CLOSING_STEPS = [
  { key: "collections", label: "Review collections" },
  { key: "refunds", label: "Review refunds" },
  { key: "recognised", label: "Review recognised revenue" },
  { key: "teacherEarnings", label: "Verify teacher earnings" },
  { key: "teacherPayouts", label: "Verify teacher payouts" },
  { key: "salaries", label: "Verify salaries" },
  { key: "marketing", label: "Verify marketing expenses" },
  { key: "otherExpenses", label: "Verify other expenses" },
  { key: "liabilities", label: "Review outstanding liabilities" },
  { key: "discrepancies", label: "Review ledger discrepancies" },
  { key: "report", label: "Generate the monthly profit report" },
] as const;

export async function monthSnapshot(month: string) {
  const policy = await getFinancePolicy();
  const r = monthRange(month);
  const now = new Date();
  const until = r.to.getTime() > now.getTime() ? now : r.to;
  const facts = await loadFacts(until, policy);
  const t = totalsFor(facts, r, { targetBps: targetBpsFor(month, policy.profitTargets), demoFeeTreatment: policy.demoFeeTreatment });
  const bal = balancesAt(facts, until);
  return {
    month,
    generatedAt: new Date().toISOString(),
    pnl: {
      grossFeesMinor: t.grossFeesMinor,
      discountsMinor: t.discountsMinor,
      refundsMinor: t.refundsMinor,
      netCollectionsMinor: t.netCollectionsMinor,
      taxCollectedMinor: t.taxCollectedMinor,
      eligibleCollectionsMinor: t.eligibleCollectionsMinor,
      recognisedRevenueMinor: t.recognisedRevenueMinor,
      teacherShareMinor: t.teacherShareMinor,
      platformShareMinor: t.platformShareMinor,
      otherPlatformRevenueMinor: t.otherPlatformRevenueMinor,
      platformRevenueMinor: t.platformRevenueMinor,
      expenses: t.expenses,
      totalExpensesMinor: t.totalExpensesMinor,
      operatingProfitMinor: t.operatingProfitMinor,
      collectionMarginPct: t.collectionMarginPct,
      platformMarginPct: t.platformMarginPct,
      target: t.target,
    },
    balances: bal,
    counts: { capturedPayments: t.capturedPaymentsCount, refunds: t.refundsCount, payingStudents: t.payingStudents },
  };
}

export type MonthSnapshot = Awaited<ReturnType<typeof monthSnapshot>>;

/** Live checklist evidence for each closing step. */
async function checklistEvidence(month: string) {
  const r = monthRange(month);
  const [payments, refunds, unsettled, payoutsOpen, salaryOpen, activeNoSalary, unlinkedMarketing, unpaidExpenses, recon] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: { in: [...CAPTURED_STATUSES] }, OR: [{ capturedAt: { gte: r.from, lt: r.to } }, { capturedAt: null, verifiedAt: { gte: r.from, lt: r.to } }] },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }),
    prisma.paymentRefund.aggregate({ where: { status: "PROCESSED", processedAt: { gte: r.from, lt: r.to } }, _sum: { amountMinor: true }, _count: { _all: true } }),
    prisma.teacherEarning.aggregate({ where: { payoutId: null, earnedAt: { lt: r.to } }, _sum: { teacherAmountMinor: true }, _count: { _all: true } }),
    prisma.teacherPayout.count({ where: { periodMonth: month, status: { not: "PAID" } } }),
    prisma.salaryRecord.count({ where: { payrollMonth: month, status: { in: ["DUE", "PARTIALLY_PAID"] } } }),
    prisma.employee.count({
      where: { status: { not: "EXITED" }, salaryType: "MONTHLY_FIXED", joiningDate: { lt: r.to }, salaryRecords: { none: { payrollMonth: month } } },
    }),
    prisma.businessExpense.count({
      where: { status: "POSTED", isPlanned: false, campaignId: null, category: { budgetGroup: "MARKETING" }, expenseDate: { gte: keyToDateColumn(`${month}-01`), lte: keyToDateColumn(r.toKey) } },
    }),
    prisma.businessExpense.count({ where: { status: "POSTED", isPlanned: false, paymentStatus: { not: "PAID" }, expenseDate: { lte: keyToDateColumn(r.toKey) } } }),
    runReconciliation(r),
  ]);
  return {
    collections: { ok: true, detail: `${payments._count._all} captured payments` , amountMinor: payments._sum.amountMinor ?? 0 },
    refunds: { ok: true, detail: `${refunds._count._all} refunds processed`, amountMinor: refunds._sum.amountMinor ?? 0 },
    recognised: { ok: !recon.findings.some((f) => f.check === "class-without-earning"), detail: recon.findings.find((f) => f.check === "class-without-earning")?.title ?? "Every delivered class has a ledger earning" },
    teacherEarnings: { ok: !recon.findings.some((f) => f.check === "earning-on-cancelled"), detail: recon.findings.find((f) => f.check === "earning-on-cancelled")?.title ?? "No earnings on cancelled classes" },
    teacherPayouts: {
      ok: payoutsOpen === 0 && (unsettled._count._all ?? 0) === 0,
      detail: `${payoutsOpen} payout(s) for ${month} not yet paid · ${unsettled._count._all} earning(s) up to month end not in a payout`,
      amountMinor: unsettled._sum.teacherAmountMinor ?? 0,
    },
    salaries: { ok: salaryOpen === 0 && activeNoSalary === 0, detail: `${salaryOpen} salary record(s) unpaid · ${activeNoSalary} monthly employee(s) without a record` },
    marketing: { ok: true, detail: unlinkedMarketing ? `${unlinkedMarketing} marketing expense(s) not linked to a campaign (excluded from campaign ROI)` : "All marketing spend is linked to campaigns" },
    otherExpenses: { ok: unpaidExpenses === 0, detail: `${unpaidExpenses} expense(s) up to month end still unpaid` },
    liabilities: { ok: true, detail: "Teacher pending payouts, unpaid salaries and unpaid bills are listed above" },
    discrepancies: {
      ok: !recon.findings.some((f) => f.severity === "critical") && (recon.ledgerIssues?.critical ?? 0) === 0,
      detail: `${recon.findings.length} analytics finding(s)${recon.ledgerIssues ? ` · ${recon.ledgerIssues.open} open payment-ledger issue(s)` : ""}`,
    },
    report: { ok: true, detail: "Snapshot is generated on close" },
  };
}

function serializePeriod(p: Awaited<ReturnType<typeof prisma.financialPeriod.findFirst>>) {
  if (!p) return null;
  return {
    ...p,
    closedAt: p.closedAt?.toISOString() ?? null,
    lastReopenedAt: p.lastReopenedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function listPeriods() {
  const months = lastMonthKeys(13).reverse();
  const rows = await prisma.financialPeriod.findMany({ where: { periodMonth: { in: months } } });
  return months.map((m) => {
    const row = rows.find((r) => r.periodMonth === m);
    return { month: m, label: monthLabel(m), status: row?.status ?? "OPEN", closedAt: row?.closedAt?.toISOString() ?? null, closeCount: row?.closeCount ?? 0, isCurrent: m === monthKeyOf(new Date()) };
  });
}

export async function periodDetail(month: string) {
  if (!isMonthKey(month)) throw new FinanceValidationError("Not a month (YYYY-MM).");
  const [row, live, evidence, history] = await Promise.all([
    prisma.financialPeriod.findUnique({ where: { periodMonth: month } }),
    monthSnapshot(month),
    checklistEvidence(month),
    prisma.auditLog.findMany({
      where: { resourceType: "FinancialPeriod", resourceId: month },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, action: true, createdAt: true, metadata: true, actor: { select: { name: true } } },
    }),
  ]);
  return {
    month,
    label: monthLabel(month),
    period: serializePeriod(row),
    steps: CLOSING_STEPS.map((s) => ({ ...s, ...evidence[s.key] })),
    live,
    history: history.map((h) => ({ id: h.id, action: h.action, at: h.createdAt.toISOString(), actor: h.actor?.name ?? null, metadata: h.metadata })),
  };
}

export async function closePeriod(actorId: string, month: string, checklist: Record<string, boolean>, note: string | null) {
  if (!isMonthKey(month)) throw new FinanceValidationError("Not a month (YYYY-MM).");
  if (month >= monthKeyOf(new Date())) throw new FinanceValidationError("Only a finished month can be closed.");
  const unconfirmed = CLOSING_STEPS.filter((s) => !checklist[s.key]);
  if (unconfirmed.length) throw new FinanceValidationError(`Confirm every step first: ${unconfirmed.map((s) => s.label).join(", ")}.`);
  const existing = await prisma.financialPeriod.findUnique({ where: { periodMonth: month } });
  if (existing?.status === "CLOSED") throw new FinanceValidationError(`${month} is already closed.`);
  const snapshot = (await monthSnapshot(month)) as unknown as Prisma.InputJsonValue;
  const row = await prisma.financialPeriod.upsert({
    where: { periodMonth: month },
    create: { periodMonth: month, status: "CLOSED", checklist, firstSnapshot: snapshot, lastSnapshot: snapshot, closedAt: new Date(), closedById: actorId, closeCount: 1 },
    update: {
      status: "CLOSED",
      checklist,
      lastSnapshot: snapshot,
      // The very first close is preserved forever.
      ...(existing?.firstSnapshot ? {} : { firstSnapshot: snapshot }),
      closedAt: new Date(),
      closedById: actorId,
      closeCount: { increment: 1 },
    },
  });
  await recordAuditLog({ actorId, action: "finance.period.close", resourceType: "FinancialPeriod", resourceId: month, metadata: { note, closeCount: row.closeCount, checklist } });
  return periodDetail(month);
}

export async function reopenPeriod(actorId: string, month: string, reason: string) {
  const existing = await prisma.financialPeriod.findUnique({ where: { periodMonth: month } });
  if (!existing) throw new FinanceNotFoundError(`${month} has never been closed.`);
  if (existing.status !== "CLOSED") throw new FinanceValidationError(`${month} is already open.`);
  await prisma.financialPeriod.update({
    where: { periodMonth: month, status: "CLOSED" },
    data: { status: "OPEN", lastReopenedAt: new Date(), lastReopenedById: actorId, lastReopenReason: reason },
  });
  await recordAuditLog({ actorId, action: "finance.period.reopen", resourceType: "FinancialPeriod", resourceId: month, metadata: { reason } });
  return periodDetail(month);
}
