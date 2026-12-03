// Not "server-only" so lib/api/respond.ts can map them to responses.

/** Bad input from the caller — safe to show on screen. */
export class BillingValidationError extends Error {
  readonly status = 400;
}

/** Not found or not yours — indistinguishable on purpose. */
export class BillingNotFoundError extends Error {
  readonly status = 404;
}

/** The action doesn't fit the record's current state (already paid, …). */
export class BillingStateError extends Error {
  readonly status = 409;
}

/** Migration 20261203220000_fee_payment_system isn't applied yet. */
export class BillingStorageMissingError extends Error {
  readonly status = 503;
  constructor() {
    super("The fee & payment tables aren't set up yet. Apply migration 20261203220000_fee_payment_system (npx prisma migrate deploy).");
  }
}

export function isMissingBillingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : "";
  return (
    code === "P2021" ||
    code === "P2022" ||
    /(ClassWallet|WalletTransaction|TeacherEarning|PaymentEvent|PaymentRefund|FeeReminder|Reconciliation|JobRun|DiscountRule|PackageRevision|RevenueShareConfig|billingCycle|selfServe).*does not exist/i.test(message)
  );
}
