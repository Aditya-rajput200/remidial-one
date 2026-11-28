// Kept out of the "server-only" payment modules so lib/api/respond.ts can map
// them — same reason as lib/students/errors.ts and lib/classes/errors.ts.

/** The package, amount or payer is wrong. Safe to show a counsellor. */
export class PaymentValidationError extends Error {
  readonly status = 400;
}

/**
 * The action can't apply to this package's current state — e.g. requesting
 * payment for something already paid, or cancelling an active package with
 * classes already scheduled against it.
 */
export class PaymentStateError extends Error {
  readonly status = 409;
}
