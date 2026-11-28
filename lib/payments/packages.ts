import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { paymentRequestEmail } from "@/lib/email/templates";
import { PaymentStateError, PaymentValidationError } from "@/lib/payments/errors";
import {
  cancelPaymentLink,
  createPaymentLink,
  formatMinor,
  isRazorpayConfigured,
  isRazorpayTestMode,
  RazorpayNotConfiguredError,
} from "@/lib/payments/razorpay";
import { loadPackageBalance } from "@/lib/payments/balance";

/**
 * Assigning packages and asking parents to pay for them
 * (docs/enhancement-audit-and-plan.md Phase 4).
 *
 * This module never marks anything paid. It creates the request and hands the
 * payer to Razorpay; the only code that can move money into PAID (and a
 * package into ACTIVE) is the signature-verified webhook in
 * lib/payments/webhook.ts. That split is the point — a client, a counsellor or
 * a forged callback cannot activate a package.
 */

/** A payment link is valid for this long. Razorpay rejects under 15 minutes. */
const PAYMENT_LINK_TTL_DAYS = 14;

export type AssignPackageInput = {
  /** Catalog package to copy from; omit for a fully custom package. */
  packageId?: string;
  name?: string;
  kind?: "FIXED_CLASSES" | "MONTHLY" | "CUSTOM";
  classesPurchased?: number;
  priceMinor?: number;
  currency?: string;
  validityDays?: number;
  paymentDueDate?: Date;
  subjectIds?: string[];
  notes?: string;
};

/**
 * Assigns a package to a student as a DRAFT. The catalog is a template: name,
 * price and class count are copied onto the StudentPackage, so later edits to
 * the catalog never rewrite what somebody was charged.
 */
export async function assignPackage(
  actor: { id: string },
  studentProfileId: string,
  input: AssignPackageInput,
) {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { id: true, user: { select: { name: true } } },
  });
  if (!student) throw new ForbiddenError("Student not found");

  const catalog = input.packageId
    ? await prisma.package.findUnique({
        where: { id: input.packageId },
        select: {
          id: true,
          name: true,
          kind: true,
          classCount: true,
          priceMinor: true,
          currency: true,
          validityDays: true,
          isActive: true,
          subjects: { select: { id: true } },
        },
      })
    : null;

  if (input.packageId && !catalog) throw new PaymentValidationError("That package no longer exists.");
  if (catalog && !catalog.isActive) {
    throw new PaymentValidationError(`"${catalog.name}" is retired. Pick an active package or build a custom one.`);
  }

  const name = input.name ?? catalog?.name;
  const kind = input.kind ?? catalog?.kind ?? "CUSTOM";
  const classesPurchased = input.classesPurchased ?? catalog?.classCount ?? null;
  const priceMinor = input.priceMinor ?? catalog?.priceMinor ?? null;
  const currency = input.currency ?? catalog?.currency ?? "INR";
  const validityDays = input.validityDays ?? catalog?.validityDays ?? 90;

  if (!name) throw new PaymentValidationError("Give the package a name.");
  if (classesPurchased === null || classesPurchased <= 0) {
    throw new PaymentValidationError("Set how many classes this package buys.");
  }
  if (priceMinor === null || priceMinor <= 0) {
    throw new PaymentValidationError("Set a price above zero.");
  }
  if (!Number.isInteger(priceMinor)) {
    throw new PaymentValidationError("Prices are whole paise — no fractions.");
  }

  const subjectIds = input.subjectIds ?? catalog?.subjects.map((subject) => subject.id) ?? [];

  const assigned = await prisma.studentPackage.create({
    data: {
      studentId: studentProfileId,
      packageId: catalog?.id,
      name,
      kind,
      classesPurchased,
      priceMinor,
      currency,
      validityDays,
      paymentDueDate: input.paymentDueDate,
      notes: input.notes,
      assignedById: actor.id,
      status: "DRAFT",
      ...(subjectIds.length > 0 ? { subjects: { connect: subjectIds.map((id) => ({ id })) } } : {}),
    },
    select: { id: true, name: true, priceMinor: true, currency: true },
  });

  // validFrom/validUntil stay null until activation: validity runs from the
  // day the parent pays, not the day a counsellor drafted the package. The
  // webhook computes them from validityDays.

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.PACKAGE_ASSIGNED,
    resourceType: "StudentPackage",
    resourceId: assigned.id,
    metadata: {
      studentProfileId,
      catalogPackageId: catalog?.id ?? null,
      classesPurchased,
      priceMinor,
      currency,
      validityDays,
    },
  });

  return { ...assigned, validityDays };
}

// ---------------------------------------------------------------------------
// Payment request
// ---------------------------------------------------------------------------

/**
 * Creates a Razorpay payment link for a package and emails it to the payer.
 *
 * Re-requesting is safe: an existing live link is returned rather than a
 * second one being created, so a counsellor clicking twice can't put two
 * payable links for the same package in a parent's inbox (the brief's
 * "prevent duplicate charges and duplicate payment records").
 */
export async function requestPayment(actor: { id: string }, studentPackageId: string) {
  if (!isRazorpayConfigured()) throw new RazorpayNotConfiguredError();

  const pkg = await prisma.studentPackage.findUnique({
    where: { id: studentPackageId },
    select: {
      id: true,
      name: true,
      status: true,
      priceMinor: true,
      currency: true,
      classesPurchased: true,
      paymentDueDate: true,
      subjects: { select: { name: true } },
      student: {
        select: {
          id: true,
          phone: true,
          user: { select: { id: true, name: true, email: true } },
          parentLinks: {
            where: { status: "APPROVED" },
            select: { parent: { select: { user: { select: { id: true, name: true, email: true } } } } },
          },
        },
      },
      payments: {
        where: { status: { in: ["CREATED", "PENDING"] } },
        orderBy: { createdAt: "desc" },
        select: { id: true, providerLinkUrl: true, amountMinor: true },
      },
    },
  });

  if (!pkg) throw new ForbiddenError("Package not found");
  if (pkg.status === "ACTIVE" || pkg.status === "EXHAUSTED") {
    throw new PaymentStateError(`"${pkg.name}" is already paid for.`);
  }
  if (pkg.status === "CANCELLED") {
    throw new PaymentStateError(`"${pkg.name}" was cancelled.`);
  }

  const existing = pkg.payments.find((payment) => payment.providerLinkUrl && payment.amountMinor === pkg.priceMinor);
  if (existing) {
    return { paymentId: existing.id, payUrl: existing.providerLinkUrl!, reused: true };
  }

  // The parent pays where there is one; otherwise the student is the payer.
  const parent = pkg.student.parentLinks[0]?.parent.user;
  const payer = parent ?? pkg.student.user;

  // The Payment row is created first so its id can be the provider's
  // reference_id — that's what links a webhook back to our record.
  const payment = await prisma.payment.create({
    data: {
      studentPackageId: pkg.id,
      payerUserId: payer.id,
      amountMinor: pkg.priceMinor,
      currency: pkg.currency,
      provider: "RAZORPAY",
      status: "CREATED",
      requestedById: actor.id,
    },
    select: { id: true },
  });

  const expireAt = new Date(Date.now() + PAYMENT_LINK_TTL_DAYS * 86_400_000);

  let link;
  try {
    link = await createPaymentLink({
      amountMinor: pkg.priceMinor,
      currency: pkg.currency,
      description: `${pkg.name} — ${pkg.classesPurchased} classes for ${pkg.student.user.name}`,
      referenceId: payment.id,
      customer: {
        name: payer.name,
        email: payer.email,
        contact: pkg.student.phone ?? undefined,
      },
      callbackUrl: appUrl(`/payments/${payment.id}/thanks`),
      expireAt,
      notes: { studentPackageId: pkg.id, paymentId: payment.id },
    });
  } catch (error) {
    // Leave a trail rather than an orphan CREATED row with no link.
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: error instanceof Error ? error.message : "Link creation failed" },
    });
    throw error;
  }

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: { providerLinkId: link.id, providerLinkUrl: link.short_url },
    }),
    prisma.studentPackage.update({
      where: { id: pkg.id },
      data: {
        status: "AWAITING_PAYMENT",
        paymentDueDate: pkg.paymentDueDate ?? expireAt,
      },
    }),
  ]);

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.PAYMENT_REQUESTED,
    resourceType: "Payment",
    resourceId: payment.id,
    metadata: {
      studentPackageId: pkg.id,
      payerUserId: payer.id,
      amountMinor: pkg.priceMinor,
      currency: pkg.currency,
      providerLinkId: link.id,
      testMode: isRazorpayTestMode(),
    },
  });

  const mail = paymentRequestEmail({
    parentName: payer.name,
    studentName: pkg.student.user.name,
    packageName: pkg.name,
    classCount: pkg.classesPurchased,
    amount: formatMinor(pkg.priceMinor, pkg.currency),
    dueDate: (pkg.paymentDueDate ?? expireAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    payUrl: link.short_url,
    subjects: pkg.subjects.map((subject) => subject.name),
    testMode: isRazorpayTestMode(),
  });
  await sendEmail({ to: payer.email, subject: mail.subject, html: mail.html });

  await createNotification({
    userId: payer.id,
    type: "PAYMENT_REQUESTED",
    title: `Payment requested: ${formatMinor(pkg.priceMinor, pkg.currency)}`,
    body: `${pkg.name} for ${pkg.student.user.name}`,
    linkUrl: "/",
  });

  return { paymentId: payment.id, payUrl: link.short_url, reused: false };
}

// ---------------------------------------------------------------------------
// Cancel
// ---------------------------------------------------------------------------

/**
 * Cancels a package. Refuses while classes are still scheduled against it —
 * cancelling underneath a booked class would leave the class uncovered and
 * the balance meaningless. Cancel or move those classes first.
 *
 * This is not a refund: issuing money back needs `payments.refund` and is
 * deliberately not implemented here (see docs/…#8.7).
 */
export async function cancelPackage(actor: { id: string }, studentPackageId: string, reason: string) {
  const balance = await loadPackageBalance(studentPackageId);
  if (!balance) throw new ForbiddenError("Package not found");
  if (balance.status === "CANCELLED") throw new PaymentStateError("That package is already cancelled.");

  if (balance.classesScheduled > 0) {
    throw new PaymentStateError(
      `${balance.classesScheduled} class${
        balance.classesScheduled === 1 ? " is" : "es are"
      } still scheduled against "${balance.name}". Cancel or move them first.`,
    );
  }

  await prisma.studentPackage.update({
    where: { id: studentPackageId },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
  });

  // A live payment link must die with the package, or a parent could still pay
  // for something that no longer exists.
  const live = await prisma.payment.findFirst({
    where: { studentPackageId, status: { in: ["CREATED", "PENDING"] }, providerLinkId: { not: null } },
    select: { id: true, providerLinkId: true },
  });
  if (live?.providerLinkId) {
    try {
      await cancelPaymentLink(live.providerLinkId);
      await prisma.payment.update({
        where: { id: live.id },
        data: { status: "FAILED", failureReason: "Package cancelled before payment" },
      });
    } catch (error) {
      // Don't fail the cancellation over it, but make it findable.
      console.error("[payments] could not cancel the provider payment link", error);
    }
  }

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.PACKAGE_CANCELLED,
    resourceType: "StudentPackage",
    resourceId: studentPackageId,
    metadata: {
      reason,
      amountPaidMinor: balance.amountPaidMinor,
      refundIssued: false,
      liveLinkCancelled: Boolean(live?.providerLinkId),
    },
  });

  return { id: studentPackageId, status: "CANCELLED", amountPaidMinor: balance.amountPaidMinor };
}
