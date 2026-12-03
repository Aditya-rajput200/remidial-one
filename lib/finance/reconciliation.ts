import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import { CAPTURED_STATUSES, loadFacts } from "@/lib/finance/engine";
import { totalsFor } from "@/lib/finance/aggregate";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import type { DateRange } from "@/lib/finance/periods";

/**
 * Read-only consistency checks between the analytics layer and its source
 * records. Nothing here edits a financial row: a finding says what doesn't
 * agree and lists the record ids to look at. (The payment / wallet ledger has
 * its own reconciliation in lib/billing — its open issues are counted too.)
 */
export type ReconFinding = {
  check: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  count: number;
  amountMinor?: number;
  sampleIds: string[];
};

export async function runReconciliation(range: Pick<DateRange, "from" | "to" | "fromKey" | "toKey">): Promise<{ findings: ReconFinding[]; ledgerIssues: { open: number; critical: number } | null; checks: { metric: string; source: number; dashboard: number; matches: boolean }[]; checkedAt: string }> {
  const findings: ReconFinding[] = [];
  const firstEarning = await prisma.teacherEarning.findFirst({ orderBy: { earnedAt: "asc" }, select: { earnedAt: true } });
  const ledgerStart = firstEarning?.earnedAt ?? null;

  // 1. Delivered classes on a paid package with no net ledger earning.
  const delivered = await prisma.booking.findMany({
    where: {
      status: { in: ["COMPLETED", "NO_SHOW"] },
      studentPackageId: { not: null },
      scheduledAt: { gte: range.from, lt: range.to },
    },
    select: { id: true, scheduledAt: true },
  });
  const earningSums = await prisma.teacherEarning.groupBy({
    by: ["bookingId"],
    where: { bookingId: { in: delivered.map((d) => d.id) } },
    _sum: { revenueMinor: true },
    _count: { _all: true },
  });
  const earned = new Map(earningSums.map((e) => [e.bookingId, e]));
  const missing = delivered.filter((d) => !earned.get(d.id));
  const legacy = ledgerStart ? missing.filter((d) => d.scheduledAt < ledgerStart) : missing;
  const live = ledgerStart ? missing.filter((d) => d.scheduledAt >= ledgerStart) : [];
  if (live.length) {
    findings.push({
      check: "class-without-earning",
      severity: "warning",
      title: "Delivered classes without a teacher earning",
      detail: "Completed / no-show classes on a paid package, after the ledger went live, with no TeacherEarning row. Their revenue isn't recognised yet.",
      count: live.length,
      sampleIds: live.slice(0, 20).map((d) => d.id),
    });
  }
  if (legacy.length) {
    findings.push({
      check: "legacy-classes",
      severity: "info",
      title: "Classes delivered before the ledger went live",
      detail: "These predate class-credit ledger earnings, so they're outside recognised revenue and teacher accruals (they may have been settled outside the system).",
      count: legacy.length,
      sampleIds: legacy.slice(0, 20).map((d) => d.id),
    });
  }

  // 2. Earnings left on cancelled classes.
  const cancelledWithEarning = await prisma.$queryRaw<{ bookingId: string; net: bigint }[]>(Prisma.sql`
    SELECT te."bookingId", SUM(te."revenueMinor")::bigint AS net
    FROM "TeacherEarning" te
    JOIN "Booking" b ON b."id" = te."bookingId"
    WHERE b."status"::text IN ('CANCELLED', 'RESCHEDULED')
    GROUP BY te."bookingId"
    HAVING SUM(te."revenueMinor") <> 0
    LIMIT 200
  `);
  if (cancelledWithEarning.length) {
    findings.push({
      check: "earning-on-cancelled",
      severity: "critical",
      title: "Cancelled classes still carry earnings",
      detail: "A cancelled or rescheduled class has a non-zero net earning (no reversal). Teacher pay and recognised revenue are overstated.",
      count: cancelledWithEarning.length,
      amountMinor: cancelledWithEarning.reduce((s, r) => s + Number(r.net), 0),
      sampleIds: cancelledWithEarning.slice(0, 20).map((r) => r.bookingId),
    });
  }

  // 3. Payout amount ≠ its linked earnings + adjustment.
  const payoutMismatch = await prisma.$queryRaw<{ id: string; amount: number; linked: bigint | null; adjustment: number }[]>(Prisma.sql`
    SELECT p."id", p."amountMinor" AS amount, p."adjustmentMinor" AS adjustment, SUM(te."teacherAmountMinor")::bigint AS linked
    FROM "TeacherPayout" p
    LEFT JOIN "TeacherEarning" te ON te."payoutId" = p."id"
    GROUP BY p."id"
    HAVING p."amountMinor" <> COALESCE(SUM(te."teacherAmountMinor"), 0) + p."adjustmentMinor"
  `);
  if (payoutMismatch.length) {
    findings.push({
      check: "payout-mismatch",
      severity: "critical",
      title: "Payout totals don't match their earnings",
      detail: "Payout amount ≠ Σ linked earnings + adjustment. An earning was re-linked or reversed after the payout was raised.",
      count: payoutMismatch.length,
      amountMinor: payoutMismatch.reduce((s, r) => s + r.amount - Number(r.linked ?? 0) - r.adjustment, 0),
      sampleIds: payoutMismatch.map((r) => r.id),
    });
  }

  // 4. Captured package payments whose package never activated.
  const orphanPaid = await prisma.payment.findMany({
    where: { status: { in: [...CAPTURED_STATUSES] }, studentPackage: { activatedAt: null } },
    select: { id: true, amountMinor: true },
    take: 200,
  });
  if (orphanPaid.length) {
    findings.push({
      check: "paid-not-active",
      severity: "critical",
      title: "Captured payments on packages that never activated",
      detail: "Money was captured but the package has no activation, so no class credits were issued.",
      count: orphanPaid.length,
      amountMinor: orphanPaid.reduce((s, p) => s + p.amountMinor, 0),
      sampleIds: orphanPaid.slice(0, 20).map((p) => p.id),
    });
  }

  // 5. Refunds larger than the payment.
  const overRefunded = await prisma.$queryRaw<{ id: string; over: bigint }[]>(Prisma.sql`
    SELECT p."id", (SUM(r."amountMinor") - p."amountMinor")::bigint AS over
    FROM "Payment" p JOIN "PaymentRefund" r ON r."paymentId" = p."id" AND r."status"::text = 'PROCESSED'
    GROUP BY p."id" HAVING SUM(r."amountMinor") > p."amountMinor"
  `);
  if (overRefunded.length) {
    findings.push({
      check: "over-refunded",
      severity: "critical",
      title: "Refunds exceed the payment",
      detail: "Processed refunds add up to more than the captured amount.",
      count: overRefunded.length,
      amountMinor: overRefunded.reduce((s, r) => s + Number(r.over), 0),
      sampleIds: overRefunded.map((r) => r.id),
    });
  }

  // 6. Gateway fees possibly counted twice (payload fee + manual gateway expense, same month).
  const doubleGateway = await prisma.$queryRaw<{ month: string }[]>(Prisma.sql`
    SELECT DISTINCT to_char(e."expenseDate", 'YYYY-MM') AS month
    FROM "BusinessExpense" e JOIN "ExpenseCategory" c ON c."id" = e."categoryId"
    WHERE c."systemKey" = 'GATEWAY' AND e."status"::text = 'POSTED' AND e."isPlanned" = false
      AND EXISTS (
        SELECT 1 FROM "Payment" p
        WHERE (p."rawPayload" #>> '{payload,payment,entity,fee}') IS NOT NULL
          AND to_char(timezone('Asia/Kolkata', COALESCE(p."capturedAt", p."verifiedAt")), 'YYYY-MM') = to_char(e."expenseDate", 'YYYY-MM')
      )
  `);
  if (doubleGateway.length) {
    findings.push({
      check: "gateway-double",
      severity: "warning",
      title: "Gateway charges may be double counted",
      detail: "These months have Razorpay fees on payment records AND hand-entered gateway expenses. Keep only one (void the manual entry if it covers the same fees).",
      count: doubleGateway.length,
      sampleIds: doubleGateway.map((r) => r.month),
    });
  }

  // 7. Aggregation self-check: dashboard collections == direct database sum.
  const [direct, settledRows] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: { in: [...CAPTURED_STATUSES] }, OR: [{ capturedAt: { gte: range.from, lt: range.to } }, { capturedAt: null, verifiedAt: { gte: range.from, lt: range.to } }] },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }),
    prisma.payment.count({ where: { status: { in: [...CAPTURED_STATUSES] }, capturedAt: null, verifiedAt: null } }),
  ]);
  if (settledRows) {
    findings.push({
      check: "captured-without-date",
      severity: "warning",
      title: "Captured payments with no capture date",
      detail: "These are dated by their last update, which can move them between periods.",
      count: settledRows,
      sampleIds: [],
    });
  }

  let ledgerIssues: { open: number; critical: number } | null = null;
  try {
    const [open, critical] = await Promise.all([
      prisma.reconciliationIssue.count({ where: { status: "OPEN" } }),
      prisma.reconciliationIssue.count({ where: { status: "OPEN", severity: "CRITICAL" } }),
    ]);
    ledgerIssues = { open, critical };
  } catch {
    ledgerIssues = null;
  }

  // Dashboard totals recomputed through the engine must equal direct sums.
  const policy = await getFinancePolicy();
  const now = new Date();
  const facts = await loadFacts(range.to.getTime() > now.getTime() ? now : range.to, policy);
  const engine = totalsFor(facts, range, { targetBps: 1500, demoFeeTreatment: policy.demoFeeTreatment });
  const directEarnings = await prisma.teacherEarning.aggregate({ where: { earnedAt: { gte: range.from, lt: range.to } }, _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true } });
  const engineCollected = engine.netCollectionsMinor + engine.refundsMinor;
  const checks = [
    { metric: "Captured payments (₹)", source: direct._sum.amountMinor ?? 0, dashboard: engineCollected },
    { metric: "Captured payments (count)", source: direct._count._all, dashboard: engine.capturedPaymentsCount },
    { metric: "Recognised revenue (₹)", source: directEarnings._sum.revenueMinor ?? 0, dashboard: engine.recognisedRevenueMinor },
    { metric: "Teacher share (₹)", source: directEarnings._sum.teacherAmountMinor ?? 0, dashboard: engine.teacherShareMinor },
    { metric: "Platform share (₹)", source: directEarnings._sum.platformAmountMinor ?? 0, dashboard: engine.platformShareMinor },
  ].map((c) => ({ ...c, matches: c.source === c.dashboard }));
  const mismatched = checks.filter((c) => !c.matches);
  if (mismatched.length) {
    findings.push({
      check: "aggregate-mismatch",
      severity: "critical",
      title: "Dashboard totals don't match source records",
      detail: mismatched.map((c) => `${c.metric}: source ${c.source} vs dashboard ${c.dashboard}`).join("; "),
      count: mismatched.length,
      sampleIds: [],
    });
  }

  return { findings, ledgerIssues, checks, checkedAt: new Date().toISOString() };
}
