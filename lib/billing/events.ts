import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { PaymentStatus } from "@/lib/generated/prisma/enums";

type Tx = Prisma.TransactionClient;

export type PaymentEventSource = "WEBHOOK" | "CHECKOUT_VERIFY" | "RECONCILE" | "ADMIN" | "SYSTEM";

/**
 * Appends to a payment's status history. Call inside the same transaction as
 * the status change so the history can never disagree with the row.
 */
export function recordPaymentEvent(
  tx: Tx,
  input: {
    paymentId: string;
    fromStatus: PaymentStatus | null;
    toStatus: PaymentStatus;
    source: PaymentEventSource;
    providerEventId?: string | null;
    note?: string | null;
    data?: unknown;
    actorId?: string | null;
  },
) {
  return tx.paymentEvent.create({
    data: {
      paymentId: input.paymentId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      source: input.source,
      providerEventId: input.providerEventId ?? null,
      note: input.note ?? null,
      data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      actorId: input.actorId ?? null,
    },
  });
}
