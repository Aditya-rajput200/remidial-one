import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { PaymentStatus } from "@/lib/generated/prisma/enums";
import { recordPaymentEvent, type PaymentEventSource } from "@/lib/billing/events";
import { lockWallet, postWalletTransaction } from "@/lib/billing/ledger";
import { billingStorageReady, getBillingProfile } from "@/lib/billing/settings";
import { CYCLE_LABEL, type BillingCycle } from "@/lib/billing/policy";

/**
 * Turns a Razorpay-confirmed, amount-matched payment into an active package.
 * The ONLY code path that does so — called by the signed checkout callback
 * (/api/payments/verify) and by the webhook, whichever lands first.
 *
 * Idempotent by construction: the payment is moved to PAID with a conditional
 * UPDATE (status not already PAID/refunded); if no row changed, someone else
 * already activated it and this call returns applied=false without touching
 * anything. The credit purchase is keyed `purchase:<lot>`, the invoice is
 * unique per payment.
 *
 * Callers MUST have verified the payment with Razorpay (captured, amount and
 * currency equal to Payment.amountMinor/currency) before calling.
 */
export async function activateVerifiedPackagePayment(input: {
  paymentId: string;
  providerPaymentId: string;
  providerOrderId?: string | null;
  method?: string | null;
  source: PaymentEventSource;
  providerEventId?: string | null;
  rawPayload?: unknown;
  actorId?: string | null;
}): Promise<
  | { applied: false }
  | { applied: true; studentPackageId: string; invoice: { id: string; number: string }; validUntil: Date }
> {
  const ledgerReady = await billingStorageReady();
  const profile = await getBillingProfile();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const current = await tx.payment.findUnique({
      where: { id: input.paymentId },
      select: {
        status: true,
        amountMinor: true,
        currency: true,
        studentPackageId: true,
        payer: { select: { name: true, email: true } },
      },
    });
    if (!current?.studentPackageId) return { applied: false } as const;

    const claimed = await tx.payment.updateMany({
      where: { id: input.paymentId, status: { in: ["CREATED", "PENDING", "AUTHORIZED", "FAILED", "EXPIRED", "CANCELLED"] } },
      data: {
        status: "PAID",
        providerPaymentId: input.providerPaymentId,
        ...(input.providerOrderId ? { providerOrderId: input.providerOrderId } : {}),
        ...(input.method ? { method: input.method } : {}),
        verifiedAt: now,
        capturedAt: now,
        failureReason: null,
        ...(input.rawPayload ? { rawPayload: input.rawPayload as Prisma.InputJsonValue } : {}),
      },
    });
    if (claimed.count === 0) return { applied: false } as const;

    if (ledgerReady) {
      await recordPaymentEvent(tx, {
        paymentId: input.paymentId,
        fromStatus: current.status as PaymentStatus,
        toStatus: "PAID",
        source: input.source,
        providerEventId: input.providerEventId,
        note: "Captured and verified with Razorpay",
        data: { providerPaymentId: input.providerPaymentId, method: input.method ?? null },
        actorId: input.actorId,
      });
    }

    const pkg = await tx.studentPackage.findUniqueOrThrow({
      where: { id: current.studentPackageId },
      select: {
        id: true,
        name: true,
        studentId: true,
        classesPurchased: true,
        validityDays: true,
        priceMinor: true,
        ...(ledgerReady
          ? {
              billingCycle: true,
              basePriceMinor: true,
              cycleDiscountMinor: true,
              promoDiscountMinor: true,
              taxMinor: true,
              discountRuleId: true,
              renewalOf: { select: { validUntil: true } },
            }
          : {}),
        student: { select: { user: { select: { name: true } } } },
      },
    });
    const ext = pkg as typeof pkg & {
      billingCycle?: BillingCycle | null;
      basePriceMinor?: number | null;
      cycleDiscountMinor?: number;
      promoDiscountMinor?: number;
      taxMinor?: number;
      discountRuleId?: string | null;
      renewalOf?: { validUntil: Date | null } | null;
    };

    // A renewal paid before the current period ends starts when it ends, so
    // paying early never shortens what the family already bought.
    const prevEnd = ext.renewalOf?.validUntil;
    const validFrom = prevEnd && prevEnd.getTime() > now.getTime() ? prevEnd : now;
    const validUntil = new Date(validFrom.getTime() + pkg.validityDays * 86_400_000);

    await tx.studentPackage.update({
      where: { id: pkg.id },
      data: { status: "ACTIVE", activatedAt: now, validFrom, validUntil },
    });

    if (ledgerReady) {
      const wallet = await lockWallet(tx, pkg.studentId);
      await postWalletTransaction(tx, wallet, {
        lotId: pkg.id,
        type: "PACKAGE_PURCHASE",
        credits: pkg.classesPurchased,
        idempotencyKey: `purchase:${pkg.id}`,
        referenceType: "Payment",
        referenceId: input.paymentId,
        reason: `${pkg.name} — payment verified`,
        actorId: input.actorId ?? null,
      });
      if (ext.discountRuleId) {
        await tx.discountRule.update({ where: { id: ext.discountRuleId }, data: { redemptionCount: { increment: 1 } } });
      }
    }

    // nextval is atomic, so two concurrent activations can't mint one number.
    const [seq] = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('invoice_number_seq')`;
    const sequence = Number(seq.nextval);
    const base = ext.basePriceMinor ?? current.amountMinor;
    const discount = (ext.cycleDiscountMinor ?? 0) + (ext.promoDiscountMinor ?? 0);
    const tax = ext.taxMinor ?? 0;
    const cycleLabel = ext.billingCycle ? CYCLE_LABEL[ext.billingCycle] : null;

    const lineItems = [
      {
        description: `${pkg.name}${cycleLabel ? ` (${cycleLabel})` : ""} — ${pkg.classesPurchased} class${pkg.classesPurchased === 1 ? "" : "es"} for ${pkg.student.user.name}`,
        quantity: 1,
        unitAmountMinor: base,
        amountMinor: base,
      },
      ...(discount > 0 ? [{ description: "Discount", quantity: 1, unitAmountMinor: -discount, amountMinor: -discount }] : []),
    ];

    const invoice = await tx.invoice.create({
      data: {
        number: `RO-${String(sequence).padStart(6, "0")}`,
        sequence,
        studentPackageId: pkg.id,
        paymentId: input.paymentId,
        lineItems: lineItems as unknown as Prisma.InputJsonValue,
        totalMinor: current.amountMinor,
        currency: current.currency,
        billedToName: current.payer?.name ?? pkg.student.user.name,
        billedToEmail: current.payer?.email ?? "",
        ...(ledgerReady
          ? {
              subtotalMinor: base,
              discountMinor: discount,
              taxMinor: tax,
              taxBreakdown:
                tax > 0 ? ([{ label: profile.taxLabel || "Tax", rateBps: profile.taxRateBps, amountMinor: tax }] as unknown as Prisma.InputJsonValue) : undefined,
              sellerSnapshot: profile as unknown as Prisma.InputJsonValue,
              paymentMethod: input.method ?? null,
            }
          : {}),
      },
      select: { id: true, number: true },
    });

    return { applied: true, studentPackageId: pkg.id, invoice, validUntil } as const;
  });
}

/**
 * Records a non-success status change (failed / expired / authorised …) with
 * its event, refusing transitions that would undo a capture. Returns whether
 * the status changed.
 */
export async function recordPaymentStatus(input: {
  paymentId: string;
  to: "FAILED" | "EXPIRED" | "CANCELLED" | "AUTHORIZED" | "PENDING";
  source: PaymentEventSource;
  reason?: string | null;
  providerPaymentId?: string | null;
  providerEventId?: string | null;
  rawPayload?: unknown;
  actorId?: string | null;
}): Promise<boolean> {
  const ledgerReady = await billingStorageReady();
  return prisma.$transaction(async (tx) => {
    const current = await tx.payment.findUnique({ where: { id: input.paymentId }, select: { status: true } });
    if (!current) return false;
    const allowedFrom: PaymentStatus[] =
      input.to === "AUTHORIZED" || input.to === "PENDING" ? ["CREATED", "PENDING"] : ["CREATED", "PENDING", "AUTHORIZED", "FAILED"];
    if (!allowedFrom.includes(current.status) || current.status === input.to) return false;
    const changed = await tx.payment.updateMany({
      where: { id: input.paymentId, status: current.status },
      data: {
        status: input.to,
        ...(input.to === "AUTHORIZED" ? { authorizedAt: new Date() } : {}),
        ...(input.reason ? { failureReason: input.reason } : {}),
        ...(input.providerPaymentId ? { providerPaymentId: input.providerPaymentId } : {}),
        ...(input.rawPayload ? { rawPayload: input.rawPayload as Prisma.InputJsonValue } : {}),
      },
    });
    if (changed.count === 0) return false;
    if (ledgerReady) {
      await recordPaymentEvent(tx, {
        paymentId: input.paymentId,
        fromStatus: current.status,
        toStatus: input.to,
        source: input.source,
        providerEventId: input.providerEventId,
        note: input.reason ?? null,
        actorId: input.actorId,
      });
    }
    return true;
  });
}
