import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification, notifyPermissionHolders } from "@/lib/notifications/create";
import { sendOwnerAlert } from "@/lib/notifications/ownerAlerts";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { notificationEmail, ownerAlertEmail } from "@/lib/email/templates";
import { generateRawToken, hashToken } from "@/lib/auth/tokens";
import { applyStage } from "@/lib/leads/service";
import { LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";
import { formatLeadNumber } from "@/lib/leads/stages";
import {
  cancelPaymentLink,
  createPaymentLink,
  fetchPayment,
  formatMinor,
  RazorpayApiError,
  RazorpayNotConfiguredError,
  verifyPaymentLinkCallbackSignature,
  type RazorpayPayment,
} from "@/lib/payments/razorpay";
import { getDemoPricing } from "@/lib/enrollment/settings";
import type { Prisma } from "@/lib/generated/prisma/client";
import { formatDemoBookingNumber, quoteDemo, type DemoQuote, type DemoTier, type PriorBooking } from "./pricing";

/**
 * Paid demo bookings.
 *
 * Money rules, all enforced here and nowhere else:
 *  - The fee is computed on the server from the admin pricing config and the
 *    lead's own booking history (quoteDemo). Nothing the browser sends is a
 *    price.
 *  - Pricing a booking locks the lead row (SELECT … FOR UPDATE), so two
 *    bookings submitted at once are priced one after the other and can't both
 *    be "the first demo".
 *  - A booking becomes paid only through markDemoPaymentPaid, reached from the
 *    signed webhook or from a signed callback that is re-confirmed with
 *    Razorpay's API — never from the browser saying "it worked".
 *  - Payment success moves the booking to AWAITING_COUNSELLOR. Scheduling is a
 *    counsellor's job (lib/demos/service.ts bookDemo with demoBookingId).
 */

type Tx = Prisma.TransactionClient;
type Actor = { id: string } | null;

/** How long a demo payment link stays payable. */
const LINK_TTL_MS = 48 * 60 * 60 * 1000;

const OPEN_PAYMENT: ("CREATED" | "PENDING")[] = ["CREATED", "PENDING"];

async function lockLead(tx: Tx, leadId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CounsellingRequest" WHERE "id" = ${leadId} FOR UPDATE`;
  if (rows.length === 0) throw new LeadNotFoundError();
}

async function priorBookings(tx: Tx, leadId: string, excludeId?: string): Promise<PriorBooking[]> {
  return tx.demoBooking.findMany({
    where: { leadId, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { tier: true, status: true, feeMinor: true, paidAt: true, refundedAt: true },
  });
}

/** The quote a lead would get right now (read-only; for staff screens). */
export async function quoteForLead(leadId: string): Promise<DemoQuote> {
  const [{ config }, priors] = await Promise.all([getDemoPricing(), priorBookings(prisma, leadId)]);
  return quoteDemo(config, priors);
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export type CreateDemoBookingInput = {
  leadId: string;
  subjects?: string[];
  preferredNote?: string | null;
  source: string;
};

export type CreatedDemoBooking = {
  bookingId: string;
  bookingNumber: number;
  /** Raw token for the family's status link. Shown once; only its hash is stored. */
  rawToken: string;
  statusUrl: string;
  feeMinor: number;
  currency: string;
  tier: DemoTier;
  explanation: string;
  reused: boolean;
};

export function statusUrlFor(bookingId: string, rawToken: string) {
  return appUrl(`/enroll/demo/${bookingId}?t=${encodeURIComponent(rawToken)}`);
}

/**
 * Creates a demo booking for a lead, priced from the current config. If the
 * lead already has an unpaid booking, that one is re-priced and reused (with a
 * fresh status token) instead of opening a second unpaid booking.
 */
export async function createDemoBooking(actor: Actor, input: CreateDemoBookingInput): Promise<CreatedDemoBooking> {
  const { config } = await getDemoPricing();
  const rawToken = generateRawToken();

  const result = await prisma.$transaction(async (tx) => {
    await lockLead(tx, input.leadId);
    const lead = await tx.counsellingRequest.findUniqueOrThrow({
      where: { id: input.leadId },
      select: { id: true, archivedAt: true, convertedStudentId: true, assignedCounselorId: true, subjects: true },
    });
    if (lead.archivedAt) throw new LeadValidationError("This lead is archived or was transferred.");
    if (lead.convertedStudentId) {
      throw new LeadValidationError("This child is already enrolled with us — your counsellor will arrange classes directly.");
    }

    const pending = await tx.demoBooking.findFirst({
      where: { leadId: lead.id, status: "PAYMENT_PENDING" },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    const quote = quoteDemo(config, await priorBookings(tx, lead.id, pending?.id));
    if (!quote.ok) throw new LeadValidationError(quote.reason);

    const status = quote.feeMinor > 0 ? "PAYMENT_PENDING" : "AWAITING_COUNSELLOR";
    const data = {
      tier: quote.tier,
      feeMinor: quote.feeMinor,
      currency: quote.currency,
      pricingSnapshot: { ...config, quotedAt: new Date().toISOString(), explanation: quote.explanation } as unknown as Prisma.InputJsonValue,
      status,
      subjects: input.subjects?.length ? input.subjects : lead.subjects,
      preferredNote: input.preferredNote ?? null,
      accessTokenHash: hashToken(rawToken),
    } as const;

    const booking = pending
      ? await tx.demoBooking.update({ where: { id: pending.id }, data, select: { id: true, bookingNumber: true } })
      : await tx.demoBooking.create({
          data: {
            ...data,
            leadId: lead.id,
            source: input.source,
            assignedCounselorId: lead.assignedCounselorId,
            createdById: actor?.id ?? null,
          },
          select: { id: true, bookingNumber: true },
        });

    await tx.counsellingRequest.update({ where: { id: lead.id }, data: { demoRequestedAt: new Date() } });
    await applyStage(tx, lead.id, status === "PAYMENT_PENDING" ? "DEMO_PAYMENT_PENDING" : "DEMO_PAID", {
      actorId: actor?.id ?? null,
      automatic: true,
      reason:
        status === "PAYMENT_PENDING"
          ? `Demo booking ${formatDemoBookingNumber(booking.bookingNumber)} — ${formatMinor(quote.feeMinor, quote.currency)} due`
          : `Demo booking ${formatDemoBookingNumber(booking.bookingNumber)} — ${quote.explanation}`,
    });
    return { booking, quote, reused: Boolean(pending) };
  });

  await recordAuditLog({
    actorId: actor?.id ?? null,
    action: AUDIT_ACTIONS.DEMO_BOOKING_CREATED,
    resourceType: "DemoBooking",
    resourceId: result.booking.id,
    metadata: {
      leadId: input.leadId,
      tier: result.quote.tier,
      feeMinor: result.quote.feeMinor,
      currency: result.quote.currency,
      source: input.source,
      reused: result.reused,
    },
  });

  if (result.quote.feeMinor === 0) await announceConfirmedBooking(result.booking.id, "included");

  return {
    bookingId: result.booking.id,
    bookingNumber: result.booking.bookingNumber,
    rawToken,
    statusUrl: statusUrlFor(result.booking.id, rawToken),
    feeMinor: result.quote.feeMinor,
    currency: result.quote.currency,
    tier: result.quote.tier,
    explanation: result.quote.explanation,
    reused: result.reused,
  };
}

// ---------------------------------------------------------------------------
// Payment link (create / retry)
// ---------------------------------------------------------------------------

export class DemoPaymentUnavailableError extends Error {
  readonly status = 503;
}

function razorpayContact(phone: string | null | undefined): string | undefined {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length >= 11 && digits.length <= 13) return `+${digits}`;
  return undefined;
}

/**
 * Returns a payable link for a PAYMENT_PENDING booking: the live one if it is
 * still valid and for the right amount, otherwise a new one (the old link is
 * cancelled first, and the partial unique index guarantees only one open
 * payment per booking). The booking is re-priced first, so a config change
 * since it was created is honoured; if it is now free, no link is made.
 */
export async function ensureDemoPaymentLink(
  bookingId: string,
  callbackToken: string,
  actor: Actor = null,
): Promise<{ payUrl: string | null; feeMinor: number; currency: string }> {
  const { config } = await getDemoPricing();

  const repriced = await prisma.$transaction(async (tx) => {
    const head = await tx.demoBooking.findUnique({ where: { id: bookingId }, select: { leadId: true } });
    if (!head) throw new LeadNotFoundError("Booking not found");
    await lockLead(tx, head.leadId);
    const booking = await tx.demoBooking.findUniqueOrThrow({ where: { id: bookingId }, select: { id: true, status: true, leadId: true, feeMinor: true } });
    if (booking.status !== "PAYMENT_PENDING") {
      throw new LeadValidationError(booking.status === "CANCELLED" ? "This booking was cancelled." : "This booking is already paid.");
    }
    const quote = quoteDemo(config, await priorBookings(tx, booking.leadId, booking.id));
    if (!quote.ok) throw new LeadValidationError(quote.reason);
    if (quote.feeMinor === 0) {
      await tx.demoBooking.update({
        where: { id: booking.id },
        data: { tier: quote.tier, feeMinor: 0, status: "AWAITING_COUNSELLOR" },
      });
      await applyStage(tx, booking.leadId, "DEMO_PAID", { actorId: actor?.id ?? null, automatic: true, reason: quote.explanation });
      return { free: true as const, quote };
    }
    if (quote.feeMinor !== booking.feeMinor) {
      await tx.demoBooking.update({
        where: { id: booking.id },
        data: {
          tier: quote.tier,
          feeMinor: quote.feeMinor,
          currency: quote.currency,
          pricingSnapshot: { ...config, quotedAt: new Date().toISOString(), explanation: quote.explanation } as unknown as Prisma.InputJsonValue,
        },
      });
    }
    return { free: false as const, quote };
  });

  if (repriced.free) {
    await announceConfirmedBooking(bookingId, "included");
    return { payUrl: null, feeMinor: 0, currency: repriced.quote.currency };
  }
  const fee = repriced.quote.feeMinor;
  const currency = repriced.quote.currency;

  const booking = await prisma.demoBooking.findUniqueOrThrow({
    where: { id: bookingId },
    select: {
      id: true,
      bookingNumber: true,
      lead: { select: { id: true, parentName: true, studentName: true, email: true, phone: true } },
      payments: {
        where: { status: { in: OPEN_PAYMENT } },
        select: { id: true, amountMinor: true, currency: true, providerLinkId: true, providerLinkUrl: true, createdAt: true },
      },
    },
  });

  const open = booking.payments[0];
  if (
    open &&
    open.providerLinkUrl &&
    open.amountMinor === fee &&
    open.currency === currency &&
    open.createdAt.getTime() + LINK_TTL_MS - 15 * 60_000 > Date.now()
  ) {
    return { payUrl: open.providerLinkUrl, feeMinor: fee, currency };
  }

  if (!booking.lead.email) {
    throw new LeadValidationError("An email address is needed for online payment. Add it to the lead and try again.");
  }

  // Retire the stale link before opening a new one.
  if (open) {
    if (open.providerLinkId) await cancelPaymentLink(open.providerLinkId).catch(() => undefined);
    await prisma.payment.updateMany({
      where: { id: open.id, status: { in: OPEN_PAYMENT } },
      data: { status: "FAILED", failureReason: "Replaced by a new payment link." },
    });
  }

  let payment: { id: string };
  try {
    payment = await prisma.payment.create({
      data: { demoBookingId: booking.id, amountMinor: fee, currency, status: "CREATED", requestedById: actor?.id ?? null },
      select: { id: true },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new LeadValidationError("A payment link is being created for this booking already. Please wait a moment and refresh.");
    }
    throw error;
  }

  try {
    const link = await createPaymentLink({
      amountMinor: fee,
      currency,
      description: `Remedial One demo class for ${booking.lead.studentName} (${formatDemoBookingNumber(booking.bookingNumber)})`,
      referenceId: payment.id,
      customer: {
        name: booking.lead.parentName || booking.lead.studentName,
        email: booking.lead.email,
        contact: razorpayContact(booking.lead.phone),
      },
      callbackUrl: statusUrlFor(booking.id, callbackToken),
      expireAt: new Date(Date.now() + LINK_TTL_MS),
      notes: { purpose: "demo_booking", demoBookingId: booking.id, leadId: booking.lead.id },
    });
    await prisma.payment.update({ where: { id: payment.id }, data: { providerLinkId: link.id, providerLinkUrl: link.short_url } });
    return { payUrl: link.short_url, feeMinor: fee, currency };
  } catch (error) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: error instanceof Error ? error.message.slice(0, 300) : "Could not create the payment link." },
    });
    if (error instanceof RazorpayNotConfiguredError) {
      throw new DemoPaymentUnavailableError("Online payment isn't available right now. Your booking is saved and our team will contact you.");
    }
    if (error instanceof RazorpayApiError) {
      throw new DemoPaymentUnavailableError(`We couldn't open the payment page (${error.message}). Please try again in a minute.`);
    }
    throw error;
  }
}

/** Issues a fresh status-link token (old links stop working). For staff "resend". */
export async function rotateBookingToken(bookingId: string): Promise<string> {
  const raw = generateRawToken();
  await prisma.demoBooking.update({ where: { id: bookingId }, data: { accessTokenHash: hashToken(raw) } });
  return raw;
}

/** Resolves a booking from its status-link token; null when it doesn't match. */
export async function bookingForToken(bookingId: string, rawToken: string) {
  if (!rawToken) return null;
  const booking = await prisma.demoBooking.findUnique({ where: { id: bookingId }, select: { id: true, accessTokenHash: true, leadId: true } });
  if (!booking || booking.accessTokenHash !== hashToken(rawToken)) return null;
  return booking;
}

// ---------------------------------------------------------------------------
// Payment outcomes (webhook + verified callback)
// ---------------------------------------------------------------------------

/**
 * Marks a demo payment PAID and the booking AWAITING_COUNSELLOR. Idempotent:
 * the conditional update means a second call (webhook after callback, or two
 * webhook event types for one payment) changes nothing and notifies no one.
 * The caller must already have confirmed the payment with Razorpay and checked
 * the amount.
 */
export async function markDemoPaymentPaid(args: {
  paymentId: string;
  providerPaymentId: string;
  providerOrderId?: string | null;
  rawPayload: unknown;
}): Promise<{ applied: boolean }> {
  const now = new Date();
  const outcome = await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({
      where: { id: args.paymentId, status: { not: "PAID" }, demoBookingId: { not: null } },
      data: {
        status: "PAID",
        providerPaymentId: args.providerPaymentId,
        providerOrderId: args.providerOrderId ?? undefined,
        verifiedAt: now,
        failureReason: null,
        rawPayload: args.rawPayload as Prisma.InputJsonValue,
      },
    });
    if (updated.count === 0) return null;

    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: args.paymentId },
      select: { demoBookingId: true, amountMinor: true, currency: true },
    });
    const booking = await tx.demoBooking.findUniqueOrThrow({
      where: { id: payment.demoBookingId! },
      select: { id: true, status: true, leadId: true, bookingNumber: true },
    });
    const wasCancelled = booking.status === "CANCELLED";
    await tx.demoBooking.update({
      where: { id: booking.id },
      data: { paidAt: now, ...(booking.status === "PAYMENT_PENDING" ? { status: "AWAITING_COUNSELLOR" } : {}) },
    });
    if (!wasCancelled) {
      await applyStage(tx, booking.leadId, "DEMO_PAID", {
        actorId: null,
        automatic: true,
        reason: `Demo fee ${formatMinor(payment.amountMinor, payment.currency)} paid (${formatDemoBookingNumber(booking.bookingNumber)})`,
      });
    }
    return { bookingId: booking.id, wasCancelled, amountMinor: payment.amountMinor, currency: payment.currency };
  });

  if (!outcome) return { applied: false };

  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.DEMO_BOOKING_PAID,
    resourceType: "DemoBooking",
    resourceId: outcome.bookingId,
    metadata: { paymentId: args.paymentId, providerPaymentId: args.providerPaymentId, amountMinor: outcome.amountMinor, currency: outcome.currency },
  });

  if (outcome.wasCancelled) {
    // Paid on a link opened before the booking was cancelled: money came in
    // for nothing. Flag it for a refund rather than silently reopening it.
    await notifyPermissionHolders("payments.read", {
      type: "PAYMENT_RECEIVED",
      title: "Demo fee paid on a cancelled booking — refund needed",
      body: formatMinor(outcome.amountMinor, outcome.currency),
      linkUrl: `/admin/demo-bookings?open=${outcome.bookingId}`,
    });
    return { applied: true };
  }

  await announceConfirmedBooking(outcome.bookingId, "paid");
  return { applied: true };
}

export async function markDemoPaymentFailed(paymentId: string, reason: string, rawPayload: unknown, providerPaymentId?: string) {
  const updated = await prisma.payment.updateMany({
    where: { id: paymentId, status: { in: OPEN_PAYMENT }, demoBookingId: { not: null } },
    data: {
      status: "FAILED",
      failureReason: reason,
      rawPayload: rawPayload as Prisma.InputJsonValue,
      ...(providerPaymentId ? { providerPaymentId } : {}),
    },
  });
  if (updated.count === 0) return;
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, select: { demoBookingId: true } });
  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.PAYMENT_FAILED,
    resourceType: "Payment",
    resourceId: paymentId,
    metadata: { demoBookingId: p?.demoBookingId, reason },
  });
  // The booking stays PAYMENT_PENDING: the family can retry from their status
  // page, which opens a fresh link.
}

/**
 * The family's redirect back from Razorpay. Its signature is checked, then the
 * payment is re-read from Razorpay and the amount compared — only then is it
 * applied (through the same idempotent function as the webhook). An unsigned
 * or mismatched redirect changes nothing; the webhook remains authoritative.
 */
export async function verifyDemoCallback(
  bookingId: string,
  params: { paymentId?: string; paymentLinkId?: string; referenceId?: string; status?: string; signature?: string },
): Promise<"applied" | "already" | "ignored"> {
  const { paymentId, paymentLinkId, referenceId, status, signature } = params;
  if (!paymentId || !paymentLinkId || !referenceId || !status || !signature) return "ignored";
  if (!verifyPaymentLinkCallbackSignature({ paymentLinkId, referenceId, status, paymentId, signature })) return "ignored";
  if (status !== "paid") return "ignored";

  const payment = await prisma.payment.findFirst({
    where: { id: referenceId, demoBookingId: bookingId, providerLinkId: paymentLinkId },
    select: { id: true, status: true, amountMinor: true, currency: true },
  });
  if (!payment) return "ignored";
  if (payment.status === "PAID") return "already";

  let confirmed: RazorpayPayment;
  try {
    confirmed = await fetchPayment(paymentId);
  } catch {
    return "ignored"; // The webhook will settle it.
  }
  if (confirmed.status !== "captured" && confirmed.status !== "authorized") return "ignored";
  if (confirmed.amount !== payment.amountMinor || confirmed.currency !== payment.currency) {
    await recordAuditLog({
      actorId: null,
      action: AUDIT_ACTIONS.PAYMENT_WEBHOOK_REJECTED,
      resourceType: "Payment",
      resourceId: payment.id,
      metadata: { reason: "callback_amount_mismatch", expectedMinor: payment.amountMinor, providerMinor: confirmed.amount, providerPaymentId: paymentId },
    });
    return "ignored";
  }
  const r = await markDemoPaymentPaid({
    paymentId: payment.id,
    providerPaymentId: paymentId,
    providerOrderId: confirmed.order_id,
    rawPayload: { source: "callback", payment: confirmed },
  });
  return r.applied ? "applied" : "already";
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

/**
 * A booking is confirmed (paid, or covered by the allowance): tell the
 * counselling team who has to schedule it, the owner, and the family.
 */
async function announceConfirmedBooking(bookingId: string, why: "paid" | "included") {
  const b = await prisma.demoBooking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      bookingNumber: true,
      feeMinor: true,
      currency: true,
      subjects: true,
      assignedCounselorId: true,
      lead: { select: { id: true, leadNumber: true, parentName: true, studentName: true, email: true, phone: true, classBand: true } },
    },
  });
  if (!b) return;
  const label = `${formatDemoBookingNumber(b.bookingNumber)} · ${b.lead.studentName}`;
  const body = [b.lead.classBand, b.subjects.join(", "), why === "paid" ? `paid ${formatMinor(b.feeMinor, b.currency)}` : "included demo"]
    .filter(Boolean)
    .join(" · ");
  const linkUrl = `/admin/demo-bookings?open=${b.id}`;

  if (b.assignedCounselorId) {
    await createNotification({ userId: b.assignedCounselorId, type: "GENERAL", title: `Demo to schedule: ${label}`, body, linkUrl });
  } else {
    await notifyPermissionHolders("demos.manage", { type: "GENERAL", title: `Demo to schedule: ${label}`, body: `${body} · no counsellor yet`, linkUrl });
  }

  if (why === "paid") {
    await sendOwnerAlert(
      "PAYMENT_RECEIVED",
      ownerAlertEmail({
        title: `Demo fee received: ${formatMinor(b.feeMinor, b.currency)}`,
        intro: `${b.lead.studentName}'s demo is paid and waiting for a counsellor to schedule it.`,
        facts: [
          ["Booking", formatDemoBookingNumber(b.bookingNumber)],
          ["Lead", formatLeadNumber(b.lead.leadNumber)],
          ["Parent", b.lead.parentName],
          ["Phone", b.lead.phone],
          ["Class", b.lead.classBand],
          ["Subjects", b.subjects.join(", ")],
        ],
        actionLabel: "Open demo bookings",
        actionUrl: appUrl(linkUrl),
      }),
    );
  }

  if (b.lead.email) {
    const mail = notificationEmail({
      name: b.lead.parentName || b.lead.studentName,
      title:
        why === "paid"
          ? `Payment received — ${b.lead.studentName}'s demo is confirmed`
          : `${b.lead.studentName}'s demo is confirmed`,
      body: `Booking ${formatDemoBookingNumber(b.bookingNumber)}. Our counselling team will call you on ${b.lead.phone} to fix a time that suits you.`,
    });
    await sendEmail({ to: b.lead.email, subject: mail.subject, html: mail.html });
  }
}
