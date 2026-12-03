import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { ownerAlertEmail, paymentFailedEmail, paymentReceivedEmail } from "@/lib/email/templates";
import { sendOwnerAlert } from "@/lib/notifications/ownerAlerts";
import { fetchPayment, formatMinor, verifyWebhookSignature } from "@/lib/payments/razorpay";
import { markDemoPaymentFailed, markDemoPaymentPaid } from "@/lib/demo-bookings/service";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Razorpay webhook processing — the ONLY place a payment becomes PAID and a
 * package becomes ACTIVE.
 *
 * Four independent guards, because this endpoint is public and its input is
 * attacker-shaped until proven otherwise:
 *
 *  1. **Signature.** HMAC-SHA256 over the raw bytes, timing-safe. No signature,
 *     no processing — and we never persist an unverified payload, so a flood of
 *     forged deliveries can't grow the database.
 *  2. **Replay.** Every accepted delivery is recorded by its provider event id
 *     (unique). A retry of an already-handled event is a no-op returning 200.
 *  3. **Provider confirmation.** We re-read the payment from Razorpay's API
 *     rather than believing the body. A valid signature proves the message came
 *     from Razorpay; it doesn't prove we parsed it the way they meant.
 *  4. **Amount match.** The provider's amount and currency must equal what we
 *     asked for. A mismatch is recorded and refused, never partially applied.
 *
 * HTTP semantics matter here: 200 means "don't retry" (handled, ignored, or
 * permanently un-handleable), 500 means "retry" (transient). Returning 500 for
 * a malformed event would make Razorpay retry it forever.
 */

export type WebhookResult = { status: number; body: Record<string, unknown> };

type RazorpayEnvelope = {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; status?: string; amount?: number; currency?: string; error_description?: string; order_id?: string } };
    payment_link?: { entity?: { id?: string; reference_id?: string; status?: string } };
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number; currency?: string; status?: string } };
  };
};

/** Stable fallback id when the provider omits the header, so retries still dedupe. */
function deriveEventId(rawBody: string, envelope: RazorpayEnvelope): string {
  const paymentId = envelope.payload?.payment?.entity?.id ?? "";
  const linkId = envelope.payload?.payment_link?.entity?.id ?? "";
  if (paymentId || linkId) return `derived:${envelope.event ?? "unknown"}:${paymentId}:${linkId}`;
  return `derived:sha256:${createHash("sha256").update(rawBody).digest("hex")}`;
}

export async function handleRazorpayWebhook(args: {
  rawBody: string;
  signature: string | null;
  eventId: string | null;
}): Promise<WebhookResult> {
  if (!verifyWebhookSignature(args.rawBody, args.signature)) {
    // Deliberately terse to the caller and not persisted: a bad signature is
    // either a misconfigured secret or someone probing. Both belong in logs,
    // neither belongs in a table an attacker can grow.
    console.error("[payments] rejected a webhook with an invalid or missing signature");
    return { status: 400, body: { error: "Invalid signature" } };
  }

  let envelope: RazorpayEnvelope;
  try {
    envelope = JSON.parse(args.rawBody) as RazorpayEnvelope;
  } catch {
    return { status: 400, body: { error: "Malformed payload" } };
  }

  const eventType = envelope.event ?? "unknown";
  const providerEventId = args.eventId?.trim() || deriveEventId(args.rawBody, envelope);

  // Guard 2: claim the event. A unique violation means we've seen it before.
  let eventRowId: string;
  try {
    const row = await prisma.paymentWebhookEvent.create({
      data: {
        providerEventId,
        eventType,
        signatureValid: true,
        payload: envelope as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    eventRowId = row.id;
  } catch {
    const existing = await prisma.paymentWebhookEvent.findUnique({
      where: { providerEventId },
      select: { id: true, handled: true },
    });
    if (!existing) {
      // Something else went wrong with the insert; let Razorpay retry.
      return { status: 500, body: { error: "Could not record the event" } };
    }
    if (existing.handled) {
      return { status: 200, body: { ok: true, duplicate: true } };
    }
    // A previous attempt recorded the event then failed mid-handling. Retry it.
    eventRowId = existing.id;
  }

  try {
    const result = await dispatch(eventType, envelope);
    await prisma.paymentWebhookEvent.update({
      where: { id: eventRowId },
      data: { handled: true, handlerError: result.note ?? null },
    });
    return { status: 200, body: { ok: true, ...(result.note ? { note: result.note } : {}) } };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown handler failure";
    await prisma.paymentWebhookEvent.update({
      where: { id: eventRowId },
      data: { handled: false, handlerError: message },
    });
    console.error("[payments] webhook handler failed", error);
    // Transient by assumption, so Razorpay retries and we try again.
    return { status: 500, body: { error: "Handler failed" } };
  }
}

async function dispatch(eventType: string, envelope: RazorpayEnvelope): Promise<{ note?: string }> {
  switch (eventType) {
    case "payment_link.paid":
    case "payment.captured":
      return applyPaid(envelope);
    case "payment.failed":
    case "payment_link.cancelled":
    case "payment_link.expired":
      return applyFailed(eventType, envelope);
    case "refund.processed":
      return applyRefund(envelope);
    default:
      // Not an error: Razorpay sends plenty we don't subscribe to logically.
      return { note: `Ignored event type ${eventType}` };
  }
}

/** Finds our Payment row from whatever identifiers the event carries. */
async function locatePayment(envelope: RazorpayEnvelope) {
  const linkEntity = envelope.payload?.payment_link?.entity;
  const paymentEntity = envelope.payload?.payment?.entity;

  const or: Prisma.PaymentWhereInput[] = [];
  if (linkEntity?.reference_id) or.push({ id: linkEntity.reference_id });
  if (linkEntity?.id) or.push({ providerLinkId: linkEntity.id });
  if (paymentEntity?.id) or.push({ providerPaymentId: paymentEntity.id });
  if (or.length === 0) return null;

  return prisma.payment.findFirst({
    where: { OR: or },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      currency: true,
      payerUserId: true,
      studentPackageId: true,
      demoBookingId: true,
      studentPackage: {
        select: {
          id: true,
          name: true,
          status: true,
          classesPurchased: true,
          validityDays: true,
          currency: true,
          student: {
            select: {
              id: true,
              assignedCounsellorId: true,
              user: { select: { id: true, name: true } },
            },
          },
        },
      },
      payer: { select: { id: true, name: true, email: true } },
    },
  });
}

async function applyPaid(envelope: RazorpayEnvelope): Promise<{ note?: string }> {
  const payment = await locatePayment(envelope);
  if (!payment) return { note: "No matching payment record" };

  // Already applied — a second event type for the same payment (we subscribe
  // to both payment_link.paid and payment.captured) must not double-apply.
  if (payment.status === "PAID") return { note: "Already paid" };

  const providerPaymentId = envelope.payload?.payment?.entity?.id;
  if (!providerPaymentId) return { note: "Event carried no payment id" };

  // Guard 3: ask the provider, don't trust the body.
  const confirmed = await fetchPayment(providerPaymentId);
  if (confirmed.status !== "captured" && confirmed.status !== "authorized") {
    return { note: `Provider reports status ${confirmed.status}; not treating as paid` };
  }

  // Guard 4: the money must match what we asked for.
  if (confirmed.amount !== payment.amountMinor || confirmed.currency !== payment.currency) {
    const reviewUrl = payment.studentPackage
      ? `/admin/students/${payment.studentPackage.student.id}`
      : `/admin/demo-bookings?open=${payment.demoBookingId}`;
    await recordAuditLog({
      actorId: null,
      action: AUDIT_ACTIONS.PAYMENT_WEBHOOK_REJECTED,
      resourceType: "Payment",
      resourceId: payment.id,
      metadata: {
        reason: "amount_or_currency_mismatch",
        expectedMinor: payment.amountMinor,
        expectedCurrency: payment.currency,
        providerMinor: confirmed.amount,
        providerCurrency: confirmed.currency,
        providerPaymentId,
      },
    });
    await notifyPermissionHolders("payments.read", {
      type: "PAYMENT_FAILED",
      title: "Payment amount mismatch needs review",
      body: `Razorpay reported ${formatMinor(confirmed.amount, confirmed.currency)} for a request of ${formatMinor(
        payment.amountMinor,
        payment.currency,
      )}. Nothing was marked paid.`,
      linkUrl: reviewUrl,
    });
    // 200: retrying an identical mismatch will never succeed.
    return { note: "Amount mismatch — refused and flagged for review" };
  }

  // Demo booking fee: its own idempotent path (lib/demo-bookings/service.ts).
  if (payment.demoBookingId) {
    const r = await markDemoPaymentPaid({
      paymentId: payment.id,
      providerPaymentId,
      providerOrderId: confirmed.order_id,
      rawPayload: envelope,
    });
    return r.applied ? {} : { note: "Already paid" };
  }

  const pkg = payment.studentPackage;
  if (!pkg) return { note: "Payment is linked to neither a package nor a demo booking" };
  const now = new Date();
  const validUntil = new Date(now.getTime() + pkg.validityDays * 86_400_000);

  const invoice = await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "PAID",
        providerPaymentId,
        providerOrderId: confirmed.order_id,
        verifiedAt: now,
        rawPayload: envelope as unknown as Prisma.InputJsonValue,
      },
    });

    // Activation happens here and nowhere else.
    await tx.studentPackage.update({
      where: { id: pkg.id },
      data: {
        status: "ACTIVE",
        activatedAt: now,
        validFrom: now,
        validUntil,
      },
    });

    // nextval is atomic, so two concurrent webhooks can't mint one number.
    const [seq] = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('invoice_number_seq')`;
    const sequence = Number(seq.nextval);

    return tx.invoice.create({
      data: {
        number: `RO-${String(sequence).padStart(6, "0")}`,
        sequence,
        studentPackageId: pkg.id,
        paymentId: payment.id,
        lineItems: [
          {
            description: `${pkg.name} — ${pkg.classesPurchased} classes for ${pkg.student.user.name}`,
            quantity: 1,
            unitAmountMinor: payment.amountMinor,
            amountMinor: payment.amountMinor,
          },
        ] as unknown as Prisma.InputJsonValue,
        totalMinor: payment.amountMinor,
        currency: payment.currency,
        billedToName: payment.payer?.name ?? pkg.student.user.name,
        billedToEmail: payment.payer?.email ?? "",
      },
      select: { id: true, number: true },
    });
  });

  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.PAYMENT_VERIFIED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: {
      studentPackageId: pkg.id,
      providerPaymentId,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      invoiceNumber: invoice.number,
      activatedPackage: true,
    },
  });
  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.INVOICE_ISSUED,
    resourceType: "Invoice",
    resourceId: invoice.id,
    metadata: { number: invoice.number, studentPackageId: pkg.id, totalMinor: payment.amountMinor },
  });

  // --- Tell everyone, outside the transaction -----------------------------
  const receiptUrl = appUrl(`/payments/receipt/${invoice.id}`);
  if (payment.payer) {
    const mail = paymentReceivedEmail({
      parentName: payment.payer.name,
      studentName: pkg.student.user.name,
      packageName: pkg.name,
      classCount: pkg.classesPurchased,
      amount: formatMinor(payment.amountMinor, payment.currency),
      invoiceNumber: invoice.number,
      receiptUrl,
      validUntil: validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    });
    await sendEmail({ to: payment.payer.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: payment.payer.id,
      type: "PAYMENT_RECEIVED",
      title: `Payment received — ${pkg.name} is active`,
      body: formatMinor(payment.amountMinor, payment.currency),
      linkUrl: "/",
    });
  }

  await createNotification({
    userId: pkg.student.user.id,
    type: "PACKAGE_ACTIVATED",
    title: `${pkg.name} is active`,
    body: `${pkg.classesPurchased} classes. Your counsellor will schedule them.`,
    linkUrl: "/student/sessions",
  });

  await sendOwnerAlert(
    "PAYMENT_RECEIVED",
    ownerAlertEmail({
      title: `Payment received: ${formatMinor(payment.amountMinor, payment.currency)}`,
      intro: `${pkg.student.user.name}'s package is now active.`,
      facts: [
        ["Student", pkg.student.user.name],
        ["Paid by", payment.payer?.name],
        ["Package", `${pkg.name} · ${pkg.classesPurchased} classes`],
        ["Amount", formatMinor(payment.amountMinor, payment.currency)],
        ["Invoice", invoice.number],
      ],
      actionLabel: "Open student",
      actionUrl: appUrl(`/admin/students/${pkg.student.id}`),
    }),
  );

  // The counsellor is the one who has to act next: schedule the classes.
  if (pkg.student.assignedCounsellorId) {
    await createNotification({
      userId: pkg.student.assignedCounsellorId,
      type: "PAYMENT_RECEIVED",
      title: `${pkg.student.user.name} has paid — ready to schedule`,
      body: `${pkg.name} · ${pkg.classesPurchased} classes`,
      linkUrl: `/admin/students/${pkg.student.id}`,
    });
  } else {
    await notifyPermissionHolders("classes.schedule", {
      type: "PAYMENT_RECEIVED",
      title: `${pkg.student.user.name} has paid — ready to schedule`,
      body: `${pkg.name} · ${pkg.classesPurchased} classes · no counsellor assigned`,
      linkUrl: `/admin/students/${pkg.student.id}`,
    });
  }

  return {};
}

async function applyFailed(eventType: string, envelope: RazorpayEnvelope): Promise<{ note?: string }> {
  const payment = await locatePayment(envelope);
  if (!payment) return { note: "No matching payment record" };
  if (payment.status === "PAID") {
    // A late failure event for something already captured must never undo it.
    return { note: "Payment already captured; ignoring failure event" };
  }

  const reason =
    envelope.payload?.payment?.entity?.error_description ??
    (eventType === "payment_link.expired" ? "The payment link expired." : "The payment was not completed.");

  if (payment.demoBookingId) {
    await markDemoPaymentFailed(payment.id, reason, envelope, envelope.payload?.payment?.entity?.id);
    return {};
  }
  const studentPackage = payment.studentPackage;
  if (!studentPackage) return { note: "Payment is linked to neither a package nor a demo booking" };

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: "FAILED",
      failureReason: reason,
      rawPayload: envelope as unknown as Prisma.InputJsonValue,
      ...(envelope.payload?.payment?.entity?.id ? { providerPaymentId: envelope.payload.payment.entity.id } : {}),
    },
  });

  // The package stays AWAITING_PAYMENT, not CANCELLED: a failed attempt is not
  // a withdrawn package, and the parent can be sent a fresh link.
  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.PAYMENT_FAILED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: { studentPackageId: payment.studentPackageId, eventType, reason },
  });

  if (payment.payer) {
    const mail = paymentFailedEmail({
      parentName: payment.payer.name,
      studentName: studentPackage.student.user.name,
      packageName: studentPackage.name,
      amount: formatMinor(payment.amountMinor, payment.currency),
      reason,
      payUrl: null,
    });
    await sendEmail({ to: payment.payer.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: payment.payer.id,
      type: "PAYMENT_FAILED",
      title: "Payment didn't go through",
      body: reason,
      linkUrl: "/",
    });
  }

  const counsellorId = studentPackage.student.assignedCounsellorId;
  if (counsellorId) {
    await createNotification({
      userId: counsellorId,
      type: "PAYMENT_FAILED",
      title: `Payment failed: ${studentPackage.student.user.name}`,
      body: reason,
      linkUrl: `/admin/students/${studentPackage.student.id}`,
    });
  }

  return {};
}

/**
 * refund.processed — records a refund issued from the Razorpay dashboard (we
 * never issue refunds from the app; payments.refund stays unimplemented).
 * Partial refunds accumulate in refundedMinor; the payment becomes REFUNDED
 * only when fully refunded. A refunded demo fee also marks its booking
 * refunded, which closes that family's included-demo allowance (see
 * lib/demo-bookings/pricing.ts). Package status is left to a human.
 */
async function applyRefund(envelope: RazorpayEnvelope): Promise<{ note?: string }> {
  const refund = envelope.payload?.refund?.entity;
  const providerPaymentId = refund?.payment_id ?? envelope.payload?.payment?.entity?.id;
  if (!refund?.amount || !providerPaymentId) return { note: "Refund event without payment id or amount" };

  const payment = await prisma.payment.findUnique({
    where: { providerPaymentId },
    select: { id: true, amountMinor: true, currency: true, refundedMinor: true, demoBookingId: true, studentPackageId: true },
  });
  if (!payment) return { note: "No matching payment record" };

  const refundedMinor = Math.min(payment.amountMinor, (payment.refundedMinor ?? 0) + refund.amount);
  const full = refundedMinor >= payment.amountMinor;
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { refundedMinor, refundedAt: now, ...(full ? { status: "REFUNDED" } : {}) },
    });
    if (full && payment.demoBookingId) {
      await tx.demoBooking.update({ where: { id: payment.demoBookingId }, data: { refundedAt: now } });
    }
  });

  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.PAYMENT_REFUNDED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: { refundId: refund.id, amountMinor: refund.amount, totalRefundedMinor: refundedMinor, full, demoBookingId: payment.demoBookingId, studentPackageId: payment.studentPackageId },
  });
  await notifyPermissionHolders("payments.read", {
    type: "GENERAL",
    title: `Refund recorded: ${formatMinor(refund.amount, payment.currency)}${full ? " (full)" : " (partial)"}`,
    body: payment.demoBookingId ? "Demo booking fee" : "Package payment",
    linkUrl: payment.demoBookingId ? `/admin/demo-bookings?open=${payment.demoBookingId}` : "/admin/payments",
  });
  return {};
}
