import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { ReconciliationSeverity } from "@/lib/generated/prisma/enums";
import { allocatedRevenueForClass, splitRevenue } from "@/lib/billing/money";
import type { BillingPolicy } from "@/lib/billing/policy";

/**
 * Financial reconciliation (brief §20). Repeatable and read-only with respect
 * to money: it NEVER edits payments, ledger rows or earnings to make totals
 * agree. Findings go to ReconciliationIssue, fingerprinted so a re-run
 * refreshes the same row; issues no longer detected are auto-resolved.
 * The only write besides issues is refreshing the ClassWallet *cache*, which
 * is not a financial record (the ledger is).
 */

type Finding = {
  check: string;
  severity: ReconciliationSeverity;
  message: string;
  resourceType?: string;
  resourceId?: string;
  details?: Record<string, unknown>;
};

const fp = (f: Finding) => `${f.check}:${f.resourceType ?? ""}:${f.resourceId ?? ""}`;

export async function runReconciliation(policy: BillingPolicy, actorId: string | null) {
  const run = await prisma.reconciliationRun.create({ data: { actorId }, select: { id: true } });
  const findings: Finding[] = [];
  const counts: Record<string, number> = {};
  const push = (f: Finding) => {
    findings.push(f);
    counts[f.check] = (counts[f.check] ?? 0) + 1;
  };

  try {
    // 1. Paid (captured) package payment whose package isn't active.
    const paidNotActive = await prisma.$queryRaw<{ id: string; lot: string; status: string }[]>`
      SELECT p.id, sp.id AS lot, sp.status::text AS status FROM "Payment" p
      JOIN "StudentPackage" sp ON sp.id = p."studentPackageId"
      WHERE p.status IN ('PAID','PARTIALLY_REFUNDED') AND sp."activatedAt" IS NULL`;
    for (const r of paidNotActive) {
      push({ check: "PAID_NOT_ACTIVATED", severity: "CRITICAL", message: `Payment received but package not activated (package is ${r.status}).`, resourceType: "Payment", resourceId: r.id, details: { studentPackageId: r.lot } });
    }

    // 2. Package activated without a verified payment (and not free).
    const activeNoPayment = await prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT sp.id, sp.name FROM "StudentPackage" sp
      WHERE sp."activatedAt" IS NOT NULL AND sp."priceMinor" > 0
        AND NOT EXISTS (SELECT 1 FROM "Payment" p WHERE p."studentPackageId" = sp.id AND p.status IN ('PAID','PARTIALLY_REFUNDED','REFUNDED'))`;
    for (const r of activeNoPayment) {
      push({ check: "ACTIVATED_WITHOUT_PAYMENT", severity: "CRITICAL", message: `"${r.name}" is active but has no verified payment.`, resourceType: "StudentPackage", resourceId: r.id });
    }

    // 3. Purchase credits must equal the purchased class count, exactly once.
    const purchaseMismatch = await prisma.$queryRaw<{ id: string; bought: number; credited: number; n: number }[]>`
      SELECT sp.id, sp."classesPurchased" AS bought, COALESCE(SUM(w.credits),0)::int AS credited, COUNT(w.id)::int AS n
      FROM "StudentPackage" sp JOIN "WalletTransaction" w ON w."studentPackageId" = sp.id AND w.type = 'PACKAGE_PURCHASE'
      GROUP BY sp.id HAVING COUNT(w.id) <> 1 OR COALESCE(SUM(w.credits),0) <> sp."classesPurchased"`;
    for (const r of purchaseMismatch) {
      push({ check: "DUPLICATE_OR_WRONG_CREDIT", severity: "CRITICAL", message: `Package credited ${r.credited} across ${r.n} purchase row(s) for ${r.bought} classes.`, resourceType: "StudentPackage", resourceId: r.id, details: r });
    }

    // 3b. Paid, ledger-era packages with no purchase credit at all.
    const activeNoCredit = await prisma.$queryRaw<{ id: string }[]>`
      SELECT sp.id FROM "StudentPackage" sp
      WHERE sp."activatedAt" IS NOT NULL AND sp."billingCycle" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "WalletTransaction" w WHERE w."studentPackageId" = sp.id AND w.type = 'PACKAGE_PURCHASE')`;
    for (const r of activeNoCredit) {
      push({ check: "ACTIVATED_WITHOUT_CREDIT", severity: "CRITICAL", message: "Package activated but no class credits were added.", resourceType: "StudentPackage", resourceId: r.id });
    }

    // 4. Double deductions for one class.
    const doubleDeduct = await prisma.$queryRaw<{ ref: string; net: number }[]>`
      SELECT "referenceId" AS ref, SUM(credits)::int AS net FROM "WalletTransaction"
      WHERE "referenceType" = 'Booking' GROUP BY "referenceId" HAVING SUM(credits) < -1`;
    for (const r of doubleDeduct) {
      push({ check: "DUPLICATE_DEDUCTION", severity: "CRITICAL", message: `Class deducted ${-r.net} credits.`, resourceType: "Booking", resourceId: r.ref });
    }

    // 5. Delivered classes on ledger-tracked packages with no deduction.
    const noShowCounts = policy.noShowPolicy === "DEDUCT";
    const missing = await prisma.$queryRaw<{ id: string; status: string }[]>`
      SELECT b.id, b.status::text AS status FROM "Booking" b
      WHERE (b.status = 'COMPLETED' OR (b.status = 'NO_SHOW' AND ${noShowCounts}))
        AND b."studentPackageId" IS NOT NULL
        AND EXISTS (SELECT 1 FROM "WalletTransaction" w WHERE w."studentPackageId" = b."studentPackageId" AND w.type = 'PACKAGE_PURCHASE')
        AND COALESCE((SELECT SUM(credits) FROM "WalletTransaction" w WHERE w."referenceType" = 'Booking' AND w."referenceId" = b.id), 0) >= 0`;
    for (const r of missing) {
      push({ check: "COMPLETED_WITHOUT_DEDUCTION", severity: "WARNING", message: `${r.status === "NO_SHOW" ? "No-show" : "Completed class"} has no credit deduction.`, resourceType: "Booking", resourceId: r.id });
    }
    // 5b. Completed classes for students on packages that couldn't be covered.
    const uncovered = await prisma.$queryRaw<{ id: string }[]>`
      SELECT b.id FROM "Booking" b
      WHERE b.status = 'COMPLETED' AND b."completedAt" > now() - interval '120 days'
        AND EXISTS (SELECT 1 FROM "ClassWallet" cw WHERE cw."studentId" = b."studentId")
        AND COALESCE((SELECT SUM(credits) FROM "WalletTransaction" w WHERE w."referenceType" = 'Booking' AND w."referenceId" = b.id), 0) >= 0
        AND b."studentPackageId" IS NULL`;
    for (const r of uncovered) {
      push({ check: "COMPLETED_WITHOUT_ENTITLEMENT", severity: "WARNING", message: "Completed class has no package/credit behind it.", resourceType: "Booking", resourceId: r.id });
    }

    // 6. Earnings vs deductions: every teacher-paid consumption has exactly
    //    one net earning matching its allocated slice; reversed ones net to 0.
    const earningRows = await prisma.$queryRaw<{ booking: string; net_credits: number; revenue: number; teacher: number; platform: number; n: number }[]>`
      SELECT w."referenceId" AS booking, SUM(w.credits)::int AS net_credits,
        COALESCE((SELECT SUM(e."revenueMinor") FROM "TeacherEarning" e WHERE e."bookingId" = w."referenceId"),0)::int AS revenue,
        COALESCE((SELECT SUM(e."teacherAmountMinor") FROM "TeacherEarning" e WHERE e."bookingId" = w."referenceId"),0)::int AS teacher,
        COALESCE((SELECT SUM(e."platformAmountMinor") FROM "TeacherEarning" e WHERE e."bookingId" = w."referenceId"),0)::int AS platform,
        (SELECT COUNT(*) FROM "TeacherEarning" e WHERE e."bookingId" = w."referenceId" AND e.kind = 'CLASS_EARNING')::int AS n
      FROM "WalletTransaction" w WHERE w."referenceType" = 'Booking' AND COALESCE(w.reason, '') NOT LIKE 'Historical class%'
      GROUP BY w."referenceId"`;
    for (const r of earningRows) {
      if (r.teacher + r.platform !== r.revenue) {
        push({ check: "EARNING_SPLIT_MISMATCH", severity: "CRITICAL", message: "Teacher + platform shares don't add up to the recognised revenue.", resourceType: "Booking", resourceId: r.booking, details: r });
      }
      if (r.net_credits === 0 && r.revenue !== 0) {
        push({ check: "EARNING_WITHOUT_DEDUCTION", severity: "CRITICAL", message: "Teacher earning recorded for a class whose credit was returned.", resourceType: "Booking", resourceId: r.booking, details: r });
      }
      if (r.n > 1 && r.net_credits < 0 && r.revenue > 0) {
        const earnings = await prisma.teacherEarning.findMany({ where: { bookingId: r.booking, kind: "CLASS_EARNING" }, select: { revenueMinor: true } });
        const single = earnings[0]?.revenueMinor ?? 0;
        if (r.revenue > single) push({ check: "DUPLICATE_EARNING", severity: "CRITICAL", message: "Class earned more than once.", resourceType: "Booking", resourceId: r.booking, details: r });
      }
    }

    // 6b. Earning amount vs the lot's allocation (detects a wrong slice).
    const lots = await prisma.$queryRaw<{ lot: string; revenue: number; classes: number; recognised: number; delivered: number; price: number; tax: number }[]>`
      SELECT sp.id AS lot, sp."classesPurchased" AS classes, (sp."priceMinor" - sp."taxMinor")::int AS revenue, sp."priceMinor" AS price, sp."taxMinor" AS tax,
        COALESCE((SELECT SUM(e."revenueMinor") FROM "TeacherEarning" e WHERE e."studentPackageId" = sp.id AND e.kind <> 'ADJUSTMENT'),0)::int AS recognised,
        COALESCE((SELECT -SUM(w.credits) FROM "WalletTransaction" w WHERE w."studentPackageId" = sp.id AND w."referenceType" = 'Booking' AND COALESCE(w.reason, '') NOT LIKE 'Historical class%'),0)::int AS delivered
      FROM "StudentPackage" sp WHERE sp."activatedAt" IS NOT NULL`;
    for (const l of lots) {
      let expected = 0;
      for (let i = 0; i < Math.min(l.delivered, l.classes); i += 1) expected += allocatedRevenueForClass(l.revenue, l.classes, i);
      // Unpaid no-shows legitimately recognise nothing, so only over-recognition is an error.
      if (l.recognised > expected || l.recognised > l.revenue) {
        push({ check: "OVER_RECOGNISED_REVENUE", severity: "CRITICAL", message: `Package recognised ${l.recognised} paise of teaching revenue; at most ${expected} expected for ${l.delivered} delivered class(es).`, resourceType: "StudentPackage", resourceId: l.lot, details: l });
      }
    }

    // 7. Refunds vs wallet adjustments.
    const outsideRefunds = await prisma.paymentRefund.findMany({ where: { status: "PROCESSED", initiatedInApp: false }, select: { id: true, paymentId: true, amountMinor: true } });
    for (const r of outsideRefunds) {
      push({ check: "REFUND_WITHOUT_ADJUSTMENT", severity: "WARNING", message: "Refund made outside the app — class credits were not adjusted. Decide whether to reverse unused credits.", resourceType: "PaymentRefund", resourceId: r.id, details: { paymentId: r.paymentId, amountMinor: r.amountMinor } });
    }
    const refundCreditMismatch = await prisma.$queryRaw<{ id: string; expected: number; posted: number }[]>`
      SELECT r.id, r."creditsReversed" AS expected,
        COALESCE((SELECT -SUM(w.credits) FROM "WalletTransaction" w WHERE w."referenceType" = 'PaymentRefund' AND w."referenceId" = r.id),0)::int AS posted
      FROM "PaymentRefund" r WHERE r.status IN ('PENDING','PROCESSED') AND r."initiatedInApp" = true`;
    for (const r of refundCreditMismatch) {
      if (r.expected !== r.posted) push({ check: "REFUND_CREDIT_MISMATCH", severity: "CRITICAL", message: `Refund should have reversed ${r.expected} credit(s) but the ledger shows ${r.posted}.`, resourceType: "PaymentRefund", resourceId: r.id });
    }
    const legacyRefunds = await prisma.$queryRaw<{ id: string; refunded: number }[]>`
      SELECT p.id, p."refundedMinor" AS refunded FROM "Payment" p
      WHERE COALESCE(p."refundedMinor",0) > 0 AND p."studentPackageId" IS NOT NULL
        AND COALESCE(p."refundedMinor",0) <> COALESCE((SELECT SUM(r."amountMinor") FROM "PaymentRefund" r WHERE r."paymentId" = p.id AND r.status = 'PROCESSED'),0)`;
    for (const r of legacyRefunds) {
      push({ check: "REFUND_TOTAL_MISMATCH", severity: "WARNING", message: "Payment's refunded total doesn't match its refund records (often a refund recorded before the refunds table existed).", resourceType: "Payment", resourceId: r.id, details: r });
    }

    // 8. Wallet cache vs ledger (cache refreshed; finding kept for visibility).
    const drift = await prisma.$queryRaw<{ id: string; cached: number; ledger: number }[]>`
      SELECT cw.id, cw.available AS cached, COALESCE((SELECT SUM(credits) FROM "WalletTransaction" w WHERE w."walletId" = cw.id),0)::int AS ledger
      FROM "ClassWallet" cw`;
    for (const d of drift) {
      if (d.cached !== d.ledger) {
        push({ check: "WALLET_CACHE_DRIFT", severity: "INFO", message: `Wallet cache showed ${d.cached}, ledger says ${d.ledger}; cache refreshed from the ledger.`, resourceType: "ClassWallet", resourceId: d.id });
        await prisma.classWallet.update({ where: { id: d.id }, data: { available: d.ledger } });
      }
    }

    // 9. Lots in negative balance (over-consumption, e.g. legacy over-booking).
    const negative = await prisma.$queryRaw<{ lot: string; bal: number }[]>`
      SELECT "studentPackageId" AS lot, SUM(credits)::int AS bal FROM "WalletTransaction"
      WHERE "studentPackageId" IS NOT NULL GROUP BY "studentPackageId" HAVING SUM(credits) < 0`;
    for (const n of negative) {
      push({ check: "NEGATIVE_LOT_BALANCE", severity: "WARNING", message: `Package balance is ${n.bal} — more classes delivered than credits.`, resourceType: "StudentPackage", resourceId: n.lot });
    }

    // 10. Stuck gateway state: captured-at-provider is checked by the payment
    //     sync job; here we surface what it couldn't resolve.
    const stuckWebhooks = await prisma.paymentWebhookEvent.findMany({
      where: { handled: false, signatureValid: true, receivedAt: { lt: new Date(Date.now() - 60 * 60 * 1000) } },
      select: { id: true, eventType: true, handlerError: true },
      take: 100,
    });
    for (const w of stuckWebhooks) {
      push({ check: "UNHANDLED_WEBHOOK", severity: "WARNING", message: `Webhook ${w.eventType} not handled: ${w.handlerError ?? "unknown error"}`, resourceType: "PaymentWebhookEvent", resourceId: w.id });
    }

    // --- Persist ----------------------------------------------------------
    const now = new Date();
    const seen = new Set<string>();
    for (const f of findings) {
      const fingerprint = fp(f);
      seen.add(fingerprint);
      await prisma.reconciliationIssue.upsert({
        where: { fingerprint },
        create: { fingerprint, check: f.check, severity: f.severity, message: f.message, resourceType: f.resourceType, resourceId: f.resourceId, details: (f.details ?? undefined) as Prisma.InputJsonValue | undefined, lastRunId: run.id },
        // A human's IGNORED stays ignored; a RESOLVED one that reappears reopens.
        update: { message: f.message, severity: f.severity, lastSeenAt: now, lastRunId: run.id, details: (f.details ?? undefined) as Prisma.InputJsonValue | undefined },
      });
      await prisma.reconciliationIssue.updateMany({ where: { fingerprint, status: "RESOLVED" }, data: { status: "OPEN", resolvedAt: null, resolutionNote: "Detected again" } });
    }
    const open = await prisma.reconciliationIssue.findMany({ where: { status: "OPEN" }, select: { id: true, fingerprint: true } });
    const gone = open.filter((o) => !seen.has(o.fingerprint)).map((o) => o.id);
    if (gone.length) {
      await prisma.reconciliationIssue.updateMany({ where: { id: { in: gone } }, data: { status: "RESOLVED", resolvedAt: now, resolutionNote: "No longer detected" } });
    }

    await prisma.reconciliationRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), summary: { ...counts, total: findings.length, autoResolved: gone.length } } });
    return { runId: run.id, total: findings.length, byCheck: counts, autoResolved: gone.length };
  } catch (error) {
    await prisma.reconciliationRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), error: error instanceof Error ? error.message.slice(0, 2000) : "failed" } });
    throw error;
  }
}

/** Unused but exported for the admin page: the split a lot's delivered classes should show. */
export function expectedSplitForLot(revenueMinor: number, classes: number, delivered: number, teacherShareBps: number) {
  let revenue = 0;
  for (let i = 0; i < Math.min(delivered, classes); i += 1) revenue += allocatedRevenueForClass(revenueMinor, classes, i);
  return splitRevenue(revenue, teacherShareBps);
}
