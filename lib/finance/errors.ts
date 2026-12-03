export class FinanceValidationError extends Error {
  status = 400;
}

export class FinanceNotFoundError extends Error {
  status = 404;
  constructor(message = "Not found") {
    super(message);
  }
}

export class FinanceConflictError extends Error {
  status = 409;
}

/** A write dated inside a CLOSED financial period. */
export class FinancePeriodLockedError extends Error {
  status = 423;
  constructor(public periodMonth: string) {
    super(`${periodMonth} is closed. Reopen the period (Financial closing, needs finance.close) before changing its records.`);
  }
}

/** The finance tables (or the fee-payment ledger they read) aren't migrated yet. */
export class FinanceSetupError extends Error {
  status = 503;
  constructor(detail?: string) {
    super(
      `Finance data isn't set up on this database yet. Apply migrations 20261203220000_fee_payment_system and 20261203230000_business_analytics (npx prisma migrate deploy).${detail ? ` (${detail})` : ""}`,
    );
  }
}

/** Prisma / Postgres errors meaning "table, column or enum value doesn't exist yet". */
export function isMissingSchema(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    code === "P2021" ||
    code === "P2022" ||
    /does not exist|invalid input value for enum|relation ".*" does not exist|column .* does not exist/i.test(message)
  );
}

export function rethrowSetup(error: unknown): never {
  if (isMissingSchema(error)) throw new FinanceSetupError();
  throw error;
}
