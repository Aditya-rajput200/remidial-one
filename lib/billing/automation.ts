import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { capturePayment, fetchOrderPayments, isRazorpayConfigured } from "@/lib/payments/razorpay";
import { announcePackagePaid, reprocessStoredWebhookEvent } from "@/lib/payments/webhook";
import { activateVerifiedPackagePayment, recordPaymentStatus } from "@/lib/billing/activation";
import { expireLapsedLots, lockWallet, openLegacyLot } from "@/lib/billing/ledger";
import { retryFailedReminders, runFeeReminders } from "@/lib/billing/reminders";
import { runReconciliation } from "@/lib/billing/reconcile";
import { getBillingPolicy } from "@/lib/billing/settings";
import { runJob, type JobResult } from "@/lib/billing/jobs";
import { istDateKey } from "@/lib/billing/rules";

/**
 * Payment status reconciliation with Razorpay (brief §23 job 6): for
 * Standard-Checkout orders still unpaid on our side, ask Razorpay what
 * happened. A captured, amount-matched payment activates exactly as the
 * webhook would (covers a lost webhook + closed browser). Orders with no
 * payment after 24h are marked EXPIRED and their draft package cancelled.
 */
export async function syncPendingPayments(now = new Date()) {
  if (!isRazorpayConfigured()) return { skipped: "Razorpay not configured" };
  const pending = await prisma.payment.findMany({
    where: {
      provider: "RAZORPAY",
      checkout: "STANDARD_CHECKOUT",
      status: { in: ["CREATED", "PENDING", "AUTHORIZED", "FAILED"] },
      providerOrderId: { not: null },
      createdAt: { lt: new Date(now.getTime() - 10 * 60 * 1000), gt: new Date(now.getTime() - 7 * 86_400_000) },
    },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      currency: true,
      providerOrderId: true,
      createdAt: true,
      payer: { select: { id: true, name: true, email: true } },
      studentPackage: { select: { id: true, name: true, status: true, classesPurchased: true, student: { select: { id: true, assignedCounsellorId: true, user: { select: { id: true, name: true } } } } } },
    },
    take: 100,
  });
  const out = { checked: pending.length, activated: 0, expired: 0, errors: 0 };
  for (const p of pending) {
    try {
      const attempts = await fetchOrderPayments(p.providerOrderId!);
      let captured = attempts.find((a) => a.status === "captured" && a.amount === p.amountMinor && a.currency === p.currency);
      const authorized = attempts.find((a) => a.status === "authorized" && a.amount === p.amountMinor && a.currency === p.currency);
      if (!captured && authorized) {
        const c = await capturePayment(authorized.id, p.amountMinor, p.currency);
        if (c.status === "captured") captured = c;
      }
      if (captured && p.studentPackage) {
        const act = await activateVerifiedPackagePayment({ paymentId: p.id, providerPaymentId: captured.id, providerOrderId: p.providerOrderId, method: captured.method, source: "RECONCILE" });
        if (act.applied) {
          out.activated += 1;
          await recordAuditLog({ actorId: null, action: AUDIT_ACTIONS.PAYMENT_VERIFIED, resourceType: "Payment", resourceId: p.id, metadata: { via: "reconcile", providerPaymentId: captured.id, invoiceNumber: act.invoice.number } });
          await announcePackagePaid({ paymentId: p.id, amountMinor: p.amountMinor, currency: p.currency, payer: p.payer, pkg: p.studentPackage, invoice: act.invoice, validUntil: act.validUntil });
        }
        continue;
      }
      const ageMs = now.getTime() - p.createdAt.getTime();
      if (attempts.length === 0 && ageMs > 86_400_000) {
        if (await recordPaymentStatus({ paymentId: p.id, to: "EXPIRED", source: "RECONCILE", reason: "Checkout abandoned — no payment attempt in 24 hours" })) {
          out.expired += 1;
          if (p.studentPackage?.status === "AWAITING_PAYMENT") {
            await prisma.studentPackage.update({ where: { id: p.studentPackage.id }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: "Checkout abandoned", renewalOfId: null } });
          }
        }
      }
    } catch (error) {
      out.errors += 1;
      console.error("[billing] payment sync failed for", p.id, error);
    }
  }
  return out;
}

/** Retries signature-verified webhook events that failed mid-handling. */
export async function retryStuckWebhooks() {
  const stuck = await prisma.paymentWebhookEvent.findMany({
    where: { handled: false, signatureValid: true, receivedAt: { lt: new Date(Date.now() - 10 * 60 * 1000), gt: new Date(Date.now() - 7 * 86_400_000) } },
    select: { id: true },
    take: 50,
  });
  let ok = 0;
  for (const e of stuck) if ((await reprocessStoredWebhookEvent(e.id)).ok) ok += 1;
  return { found: stuck.length, reprocessed: ok };
}

/**
 * Opens ledgers for packages paid before the ledger existed (idempotent).
 * Historical classes are recorded as consumed without teacher earnings —
 * see docs/fee-payment-system.md §4.
 */
export async function openLegacyLedgers(actorId: string | null) {
  const policy = await getBillingPolicy();
  const lots = await prisma.studentPackage.findMany({
    where: { activatedAt: { not: null }, walletTransactions: { none: { type: "PACKAGE_PURCHASE" } } },
    select: { id: true, studentId: true },
    take: 500,
  });
  let opened = 0;
  for (const lot of lots) {
    const did = await prisma.$transaction(
      async (tx) => {
        const wallet = await lockWallet(tx, lot.studentId);
        return openLegacyLot(tx, wallet, lot.id, policy, actorId);
      },
      { timeout: 30_000 },
    );
    if (did) opened += 1;
  }
  return { candidates: lots.length, opened };
}

/**
 * Everything the billing cron does, each step as its own persistent,
 * duplicate-proof job. Window keys are IST dates (daily jobs) or IST
 * date+hour (frequent jobs), so calling the cron more often than daily makes
 * the frequent jobs run more often and the daily ones still once a day.
 */
export async function runBillingAutomation(opts: { force?: boolean } = {}): Promise<JobResult[]> {
  const now = new Date();
  const day = istDateKey(now);
  const hour = `${day}T${String(new Date(now.getTime() + 5.5 * 3_600_000).getUTCHours()).padStart(2, "0")}`;
  const policy = await getBillingPolicy();
  const results: JobResult[] = [];
  results.push(await runJob("billing.payment-sync", hour, () => syncPendingPayments(now), opts));
  results.push(await runJob("billing.webhook-retry", hour, () => retryStuckWebhooks(), opts));
  results.push(await runJob("billing.credit-expiry", day, () => expireLapsedLots(now), opts));
  results.push(await runJob("billing.reminders", day, () => runFeeReminders(policy, now), opts));
  results.push(await runJob("billing.reminder-retry", hour, () => retryFailedReminders(policy), opts));
  results.push(await runJob("billing.reconcile", day, () => runReconciliation(policy, null), opts));
  return results;
}
