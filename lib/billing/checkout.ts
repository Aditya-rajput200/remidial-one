import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { assertParentOf } from "@/lib/parents/overview";
import {
  capturePayment,
  createOrder,
  fetchPayment,
  isRazorpayConfigured,
  isRazorpayTestMode,
  publicKeyId,
  RazorpayNotConfiguredError,
  verifyCheckoutSignature,
} from "@/lib/payments/razorpay";
import { announcePackagePaid } from "@/lib/payments/webhook";
import { activateVerifiedPackagePayment, recordPaymentStatus } from "@/lib/billing/activation";
import { recordPaymentEvent } from "@/lib/billing/events";
import { ensurePlanRevision, quotePlan } from "@/lib/billing/pricing";
import { getBillingPolicy, getBillingProfile } from "@/lib/billing/settings";
import { BillingNotFoundError, BillingStateError, BillingValidationError } from "@/lib/billing/errors";
import { CYCLE_LABEL } from "@/lib/billing/policy";

/**
 * Parent self-serve purchase with Razorpay Standard Checkout.
 *
 *  1. create-order: the browser sends only { studentId, planId, promoCode }.
 *     The server checks the parent↔child link, prices the plan from the
 *     database, creates a StudentPackage (AWAITING_PAYMENT, price snapshot) +
 *     Payment + Razorpay order, and returns what checkout.js needs. No amount
 *     from the browser is ever used.
 *  2. verify: checkout.js's success handler posts the order id, payment id
 *     and signature. We verify the HMAC, re-fetch the payment from Razorpay,
 *     require the amount/currency/order to match, capture if only authorised,
 *     and activate via the same function the webhook uses.
 *
 * The webhook remains the safety net: if the browser closes before verify,
 * order.paid / payment.captured activates the package anyway.
 */

const ORDER_REUSE_WINDOW_MS = 12 * 60 * 60 * 1000;

export async function createCheckoutOrder(
  user: { id: string; name: string; email: string },
  input: { studentId: string; planId: string; promoCode?: string | null; renewalOfId?: string | null },
) {
  if (!isRazorpayConfigured()) throw new RazorpayNotConfiguredError();
  if (!checkRateLimit(`checkout:${user.id}`, 10, 10 * 60 * 1000)) throw new RateLimitedError("Too many payment attempts. Please wait a few minutes.");

  await assertParentOf(user.id, input.studentId);

  const [policy, profile] = await Promise.all([getBillingPolicy(), getBillingProfile()]);
  const { plan, quote, promo } = await quotePlan({ planId: input.planId, promoCode: input.promoCode, policy, profile, requireSelfServe: true });
  if (quote.finalMinor < 100) throw new BillingValidationError("This plan's price is below the ₹1 minimum for online payment. Ask your counsellor.");

  const student = await prisma.studentProfile.findUniqueOrThrow({
    where: { id: input.studentId },
    select: { id: true, studentCode: true, phone: true, user: { select: { name: true } } },
  });

  // Renewal: must be this child's paid lot, and renewed at most once.
  const prev = input.renewalOfId
    ? await prisma.studentPackage.findUnique({
        where: { id: input.renewalOfId },
        select: { studentId: true, activatedAt: true, renewedBy: { select: { id: true, status: true } } },
      })
    : null;
  if (input.renewalOfId) {
    if (!prev || prev.studentId !== input.studentId || !prev.activatedAt) throw new BillingNotFoundError("That package can't be renewed.");
    if (prev.renewedBy && prev.renewedBy.status !== "AWAITING_PAYMENT" && prev.renewedBy.status !== "CANCELLED") {
      throw new BillingStateError("This package has already been renewed.");
    }
  }

  // Duplicate protection: re-opening checkout for the same thing reuses the
  // live order instead of creating a second payable one.
  const existing = await prisma.payment.findFirst({
    where: {
      checkout: "STANDARD_CHECKOUT",
      status: { in: ["CREATED", "PENDING", "FAILED"] },
      providerOrderId: { not: null },
      amountMinor: quote.finalMinor,
      createdAt: { gte: new Date(Date.now() - ORDER_REUSE_WINDOW_MS) },
      payerUserId: user.id,
      studentPackage: { studentId: input.studentId, packageId: plan.id, status: "AWAITING_PAYMENT", renewalOfId: input.renewalOfId ?? null },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, providerOrderId: true, studentPackageId: true },
  });

  // An abandoned renewal attempt for a different plan/price gives way to this
  // one. Its order is marked CANCELLED; if the family pays it anyway, the
  // money is still honoured (activation accepts CANCELLED → PAID).
  if (!existing && prev?.renewedBy) {
    await prisma.$transaction([
      prisma.studentPackage.update({
        where: { id: prev.renewedBy.id },
        data: { renewalOfId: null, ...(prev.renewedBy.status === "AWAITING_PAYMENT" ? { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Replaced by a newer renewal attempt" } : {}) },
      }),
    ]);
    const stale = await prisma.payment.findMany({ where: { studentPackageId: prev.renewedBy.id, status: { in: ["CREATED", "PENDING"] } }, select: { id: true } });
    for (const p of stale) await recordPaymentStatus({ paymentId: p.id, to: "CANCELLED", source: "SYSTEM", reason: "Replaced by a newer renewal attempt" });
  }

  let paymentId: string;
  let orderId: string;
  if (existing?.providerOrderId) {
    paymentId = existing.id;
    orderId = existing.providerOrderId;
  } else {
    const created = await prisma.$transaction(async (tx) => {
      const revision = await ensurePlanRevision(tx, plan.id, null);
      const lot = await tx.studentPackage.create({
        data: {
          studentId: input.studentId,
          packageId: plan.id,
          name: plan.name,
          kind: plan.kind,
          classesPurchased: plan.classCount!,
          priceMinor: quote.finalMinor,
          currency: plan.currency,
          validityDays: plan.validityDays,
          status: "AWAITING_PAYMENT",
          billingCycle: plan.billingCycle,
          basePriceMinor: quote.basePriceMinor,
          cycleDiscountMinor: quote.cycleDiscountMinor,
          promoDiscountMinor: quote.promoDiscountMinor,
          discountRuleId: promo?.id ?? null,
          promoCode: promo?.code ?? null,
          taxMinor: quote.taxMinor,
          packageRevisionId: revision.id,
          renewalOfId: input.renewalOfId ?? null,
          purchasedById: user.id,
          ...(plan.subjects.length > 0 ? { subjects: { connect: plan.subjects.map((s) => ({ id: s.id })) } } : {}),
        },
        select: { id: true },
      });
      const payment = await tx.payment.create({
        data: {
          studentPackageId: lot.id,
          payerUserId: user.id,
          amountMinor: quote.finalMinor,
          currency: plan.currency,
          provider: "RAZORPAY",
          status: "CREATED",
          checkout: "STANDARD_CHECKOUT",
          requestedById: user.id,
        },
        select: { id: true },
      });
      await recordPaymentEvent(tx, { paymentId: payment.id, fromStatus: null, toStatus: "CREATED", source: "SYSTEM", note: "Parent opened checkout", actorId: user.id });
      return { lotId: lot.id, paymentId: payment.id };
    });

    try {
      const order = await createOrder({
        amountMinor: quote.finalMinor,
        currency: plan.currency,
        receipt: created.paymentId,
        notes: { paymentId: created.paymentId, studentPackageId: created.lotId, studentCode: student.studentCode },
      });
      await prisma.payment.update({ where: { id: created.paymentId }, data: { providerOrderId: order.id } });
      paymentId = created.paymentId;
      orderId = order.id;
    } catch (error) {
      await recordPaymentStatus({ paymentId: created.paymentId, to: "FAILED", source: "SYSTEM", reason: error instanceof Error ? error.message : "Order creation failed" });
      await prisma.studentPackage.update({ where: { id: created.lotId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Payment order could not be created" } });
      throw error;
    }

    await recordAuditLog({
      actorId: user.id,
      action: AUDIT_ACTIONS.CHECKOUT_ORDER_CREATED,
      resourceType: "Payment",
      resourceId: paymentId,
      metadata: {
        studentId: input.studentId,
        planId: plan.id,
        billingCycle: plan.billingCycle,
        basePriceMinor: quote.basePriceMinor,
        discountMinor: quote.discountMinor,
        finalMinor: quote.finalMinor,
        promoCode: promo?.code ?? null,
        renewalOfId: input.renewalOfId ?? null,
        providerOrderId: orderId,
        testMode: isRazorpayTestMode(),
      },
    });
  }

  return {
    paymentId,
    orderId,
    keyId: publicKeyId(),
    amountMinor: quote.finalMinor,
    currency: plan.currency,
    name: "Remedial One",
    description: `${plan.name} · ${CYCLE_LABEL[plan.billingCycle]} · ${plan.classCount} class${plan.classCount === 1 ? "" : "es"} for ${student.user.name}`,
    prefill: { name: user.name, email: user.email, contact: student.phone ?? undefined },
    testMode: isRazorpayTestMode(),
    quote,
  };
}

/**
 * Handles checkout.js's success callback. A valid response here is a
 * convenience — the package activates even if this is never called (webhook).
 */
export async function verifyCheckoutPayment(
  user: { id: string },
  input: { orderId: string; providerPaymentId: string; signature: string },
): Promise<{ status: "PAID" | "PENDING"; paymentId: string; invoiceId: string | null }> {
  const payment = await prisma.payment.findFirst({
    where: { providerOrderId: input.orderId, provider: "RAZORPAY" },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      currency: true,
      payerUserId: true,
      payer: { select: { id: true, name: true, email: true } },
      invoice: { select: { id: true } },
      studentPackage: {
        select: {
          id: true,
          name: true,
          classesPurchased: true,
          student: { select: { id: true, assignedCounsellorId: true, user: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!payment?.studentPackage) throw new BillingNotFoundError("Payment not found");
  if (payment.payerUserId !== user.id) await assertParentOf(user.id, payment.studentPackage.student.id);

  if (payment.status === "PAID") return { status: "PAID", paymentId: payment.id, invoiceId: payment.invoice?.id ?? null };

  if (!verifyCheckoutSignature({ orderId: input.orderId, paymentId: input.providerPaymentId, signature: input.signature })) {
    // Logged, never acted on. The webhook still decides if this was real.
    await recordAuditLog({
      actorId: user.id,
      action: AUDIT_ACTIONS.PAYMENT_WEBHOOK_REJECTED,
      resourceType: "Payment",
      resourceId: payment.id,
      metadata: { reason: "invalid_checkout_signature", orderId: input.orderId },
    });
    throw new BillingValidationError("We couldn't verify this payment. If money was debited, it will be confirmed automatically within a few minutes.");
  }

  let confirmed = await fetchPayment(input.providerPaymentId);
  if (confirmed.order_id !== input.orderId) throw new BillingValidationError("This payment doesn't belong to this order.");
  if (confirmed.amount !== payment.amountMinor || confirmed.currency !== payment.currency) {
    await recordAuditLog({
      actorId: null,
      action: AUDIT_ACTIONS.PAYMENT_WEBHOOK_REJECTED,
      resourceType: "Payment",
      resourceId: payment.id,
      metadata: { reason: "amount_or_currency_mismatch", expectedMinor: payment.amountMinor, providerMinor: confirmed.amount, via: "checkout_verify" },
    });
    throw new BillingStateError("The paid amount doesn't match the order. Our team has been alerted.");
  }
  if (confirmed.status === "authorized") {
    await recordPaymentStatus({ paymentId: payment.id, to: "AUTHORIZED", source: "CHECKOUT_VERIFY", providerPaymentId: confirmed.id });
    confirmed = await capturePayment(confirmed.id, payment.amountMinor, payment.currency);
  }
  if (confirmed.status !== "captured") {
    if (confirmed.status === "failed") {
      await recordPaymentStatus({ paymentId: payment.id, to: "FAILED", source: "CHECKOUT_VERIFY", reason: confirmed.error_description ?? "Payment failed", providerPaymentId: confirmed.id });
    }
    return { status: "PENDING", paymentId: payment.id, invoiceId: null };
  }

  const activation = await activateVerifiedPackagePayment({
    paymentId: payment.id,
    providerPaymentId: confirmed.id,
    providerOrderId: input.orderId,
    method: confirmed.method,
    source: "CHECKOUT_VERIFY",
    actorId: user.id,
  });
  if (activation.applied) {
    await recordAuditLog({
      actorId: user.id,
      action: AUDIT_ACTIONS.PAYMENT_VERIFIED,
      resourceType: "Payment",
      resourceId: payment.id,
      metadata: { studentPackageId: activation.studentPackageId, providerPaymentId: confirmed.id, amountMinor: payment.amountMinor, invoiceNumber: activation.invoice.number, via: "checkout_verify" },
    });
    await announcePackagePaid({
      paymentId: payment.id,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      payer: payment.payer,
      pkg: payment.studentPackage,
      invoice: activation.invoice,
      validUntil: activation.validUntil,
    });
    return { status: "PAID", paymentId: payment.id, invoiceId: activation.invoice.id };
  }
  const fresh = await prisma.invoice.findUnique({ where: { paymentId: payment.id }, select: { id: true } });
  return { status: "PAID", paymentId: payment.id, invoiceId: fresh?.id ?? null };
}
