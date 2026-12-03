import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { createRefund, formatMinor } from "@/lib/payments/razorpay";
import { recordPaymentEvent } from "@/lib/billing/events";
import { lockWallet, postWalletTransaction } from "@/lib/billing/ledger";
import { billingStorageReady } from "@/lib/billing/settings";
import { BillingStateError, BillingValidationError } from "@/lib/billing/errors";

/**
 * Refunds.
 *
 * In-app refunds (payments.refund — SUPER_ADMIN by default): the unused
 * credits being refunded are taken off the lot FIRST, in one transaction with
 * the PaymentRefund row, so a family can't spend credits that are on their
 * way back as money. If Razorpay then rejects the refund, the credits are
 * reinstated with a compensating row.
 *
 * Teacher earnings already recognised are never reversed by a refund: those
 * classes were delivered. Unused prepaid credit was never teacher income, so
 * refunding it needs no earning change. (A refund for a delivered class is a
 * business decision — record it with an earning ADJUSTMENT.)
 */

export async function initiateRefund(input: {
  actorId: string;
  paymentId: string;
  amountMinor: number;
  creditsToReverse: number;
  reason: string;
}) {
  if (!input.reason.trim()) throw new BillingValidationError("Give a reason for the refund.");
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new BillingValidationError("Refund amount must be positive.");
  if (!Number.isInteger(input.creditsToReverse) || input.creditsToReverse < 0) throw new BillingValidationError("Credits to reverse must be 0 or more.");

  const payment = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      currency: true,
      providerPaymentId: true,
      studentPackageId: true,
      refunds: { where: { status: { in: ["PENDING", "PROCESSED"] } }, select: { amountMinor: true } },
      studentPackage: { select: { studentId: true, name: true } },
    },
  });
  if (!payment || !payment.providerPaymentId) throw new BillingValidationError("Payment not found or not captured.");
  if (payment.status !== "PAID" && payment.status !== "PARTIALLY_REFUNDED") throw new BillingStateError("Only a captured payment can be refunded.");

  const alreadyRefunding = payment.refunds.reduce((s, r) => s + r.amountMinor, 0);
  const refundable = payment.amountMinor - alreadyRefunding;
  if (input.amountMinor > refundable) {
    throw new BillingValidationError(`At most ${formatMinor(refundable, payment.currency)} can still be refunded on this payment.`);
  }

  // 1. Record the refund and pull the credits back, atomically.
  const refund = await prisma.$transaction(async (tx) => {
    const row = await tx.paymentRefund.create({
      data: {
        paymentId: payment.id,
        amountMinor: input.amountMinor,
        status: "PENDING",
        reason: input.reason.trim(),
        requestedById: input.actorId,
        creditsReversed: input.creditsToReverse,
      },
      select: { id: true },
    });
    if (input.creditsToReverse > 0) {
      if (!payment.studentPackageId || !payment.studentPackage) throw new BillingStateError("This payment has no class package to take credits from.");
      const reserved = await tx.booking.count({ where: { studentPackageId: payment.studentPackageId, status: { in: ["PENDING", "CONFIRMED"] } } });
      const bal = await tx.walletTransaction.aggregate({ where: { studentPackageId: payment.studentPackageId }, _sum: { credits: true } });
      const free = (bal._sum.credits ?? 0) - reserved;
      if (input.creditsToReverse > free) {
        throw new BillingStateError(
          `Only ${Math.max(0, free)} unused credit(s) can be reversed — ${reserved} are held by scheduled classes. Cancel those first or reverse fewer.`,
        );
      }
      const wallet = await lockWallet(tx, payment.studentPackage.studentId);
      await postWalletTransaction(tx, wallet, {
        lotId: payment.studentPackageId,
        type: "REFUND_ADJUSTMENT",
        credits: -input.creditsToReverse,
        idempotencyKey: `refund:${row.id}`,
        referenceType: "PaymentRefund",
        referenceId: row.id,
        reason: input.reason.trim(),
        actorId: input.actorId,
      });
    }
    return row;
  });

  // 2. Ask Razorpay. The refund id travels in notes so a webhook that beats
  // this response can still find the row.
  try {
    const provider = await createRefund({
      paymentId: payment.providerPaymentId,
      amountMinor: input.amountMinor,
      receipt: refund.id,
      notes: { refundId: refund.id, paymentId: payment.id },
    });
    await prisma.paymentRefund.update({ where: { id: refund.id }, data: { providerRefundId: provider.id } });
    if (provider.status === "processed") {
      await applyProviderRefund({ providerRefundId: provider.id, providerPaymentId: payment.providerPaymentId, amountMinor: provider.amount, status: "processed", notes: { refundId: refund.id } });
    }
  } catch (error) {
    await failRefund(refund.id, error instanceof Error ? error.message : "Refund request failed", input.actorId);
    throw error;
  }

  await recordAuditLog({
    actorId: input.actorId,
    action: AUDIT_ACTIONS.PAYMENT_REFUND_REQUESTED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: { refundId: refund.id, amountMinor: input.amountMinor, creditsReversed: input.creditsToReverse, reason: input.reason.trim() },
  });
  return { refundId: refund.id };
}

async function failRefund(refundId: string, reason: string, actorId: string | null) {
  await prisma.$transaction(async (tx) => {
    const row = await tx.paymentRefund.findUnique({
      where: { id: refundId },
      select: { status: true, creditsReversed: true, payment: { select: { studentPackageId: true, studentPackage: { select: { studentId: true } } } } },
    });
    if (!row || row.status === "FAILED") return;
    await tx.paymentRefund.update({ where: { id: refundId }, data: { status: "FAILED", failureReason: reason.slice(0, 500) } });
    if (row.creditsReversed > 0 && row.payment.studentPackageId && row.payment.studentPackage) {
      const wallet = await lockWallet(tx, row.payment.studentPackage.studentId);
      await postWalletTransaction(tx, wallet, {
        lotId: row.payment.studentPackageId,
        type: "CREDIT_REVERSAL",
        credits: row.creditsReversed,
        idempotencyKey: `refund-fail:${refundId}`,
        referenceType: "PaymentRefund",
        referenceId: refundId,
        reason: `Refund failed — credits reinstated (${reason.slice(0, 120)})`,
        actorId,
      });
    }
  });
}

/**
 * Applies a refund Razorpay reports (webhook, or the synchronous response).
 * Idempotent on the refund row's status. A refund we didn't start (made in
 * the Razorpay dashboard) is recorded with initiatedInApp=false and flagged:
 * its credits were NOT taken back, so a human must decide.
 */
export async function applyProviderRefund(input: {
  providerRefundId: string;
  providerPaymentId: string;
  amountMinor: number;
  status: "processed" | "failed";
  notes?: Record<string, string>;
  rawPayload?: unknown;
}): Promise<{ note?: string }> {
  const payment = await prisma.payment.findUnique({
    where: { providerPaymentId: input.providerPaymentId },
    select: { id: true, status: true, amountMinor: true, currency: true, refundedMinor: true, demoBookingId: true, studentPackageId: true },
  });
  if (!payment) return { note: "No matching payment record" };

  // Before the billing migration: keep the original behaviour (running total only).
  if (!(await billingStorageReady())) {
    const refundedMinor = Math.min(payment.amountMinor, (payment.refundedMinor ?? 0) + input.amountMinor);
    if (input.status !== "processed") return { note: "Refund failed at provider" };
    await prisma.payment.update({ where: { id: payment.id }, data: { refundedMinor, refundedAt: new Date(), ...(refundedMinor >= payment.amountMinor ? { status: "REFUNDED" } : {}) } });
    return {};
  }

  let row = await prisma.paymentRefund.findFirst({
    where: { OR: [{ providerRefundId: input.providerRefundId }, ...(input.notes?.refundId ? [{ id: input.notes.refundId }] : [])] },
    select: { id: true, status: true, initiatedInApp: true },
  });
  if (!row) {
    row = await prisma.paymentRefund.create({
      data: {
        paymentId: payment.id,
        providerRefundId: input.providerRefundId,
        amountMinor: input.amountMinor,
        status: "PENDING",
        reason: "Issued outside the app (Razorpay dashboard)",
        initiatedInApp: false,
        rawPayload: (input.rawPayload ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      select: { id: true, status: true, initiatedInApp: true },
    });
  }

  if (input.status === "failed") {
    await failRefund(row.id, "Razorpay reported the refund as failed", null);
    return {};
  }
  if (row.status === "PROCESSED") return { note: "Refund already applied" };

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.paymentRefund.updateMany({
      where: { id: row!.id, status: { not: "PROCESSED" } },
      data: { status: "PROCESSED", processedAt: now, providerRefundId: input.providerRefundId },
    });
    if (claimed.count === 0) return null;
    const processed = await tx.paymentRefund.aggregate({ where: { paymentId: payment.id, status: "PROCESSED" }, _sum: { amountMinor: true } });
    const refundedMinor = Math.min(payment.amountMinor, processed._sum.amountMinor ?? 0);
    const full = refundedMinor >= payment.amountMinor;
    const to = full ? "REFUNDED" : "PARTIALLY_REFUNDED";
    await tx.payment.update({ where: { id: payment.id }, data: { refundedMinor, refundedAt: now, status: to } });
    if (payment.status !== to) {
      await recordPaymentEvent(tx, { paymentId: payment.id, fromStatus: payment.status, toStatus: to, source: "WEBHOOK", note: `Refund ${input.providerRefundId}` });
    }
    if (full && payment.demoBookingId) {
      await tx.demoBooking.update({ where: { id: payment.demoBookingId }, data: { refundedAt: now } });
    }
    return { refundedMinor, full };
  });
  if (!result) return { note: "Refund already applied" };

  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.PAYMENT_REFUNDED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: {
      refundId: input.providerRefundId,
      amountMinor: input.amountMinor,
      totalRefundedMinor: result.refundedMinor,
      full: result.full,
      initiatedInApp: row.initiatedInApp,
      demoBookingId: payment.demoBookingId,
      studentPackageId: payment.studentPackageId,
    },
  });
  await notifyPermissionHolders("payments.read", {
    type: "GENERAL",
    title: `Refund recorded: ${formatMinor(input.amountMinor, payment.currency)}${result.full ? " (full)" : " (partial)"}`,
    body: row.initiatedInApp
      ? payment.demoBookingId
        ? "Demo booking fee"
        : "Package payment"
      : "Made outside the app — class credits were NOT adjusted. Review in Billing → Reconciliation.",
    linkUrl: payment.demoBookingId ? `/admin/demo-bookings?open=${payment.demoBookingId}` : "/admin/billing?tab=reconciliation",
  });
  return {};
}
