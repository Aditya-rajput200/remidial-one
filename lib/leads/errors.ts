// Kept out of the server-only graph so lib/api/respond.ts can map them.

/** A clash the counsellor must resolve (duplicate lead, already transferred). */
export class LeadConflictError extends Error {
  readonly status = 409;
  constructor(
    message: string,
    /** Optional id of the existing record the UI can link to. */
    readonly existingId?: string,
  ) {
    super(message);
    this.name = "LeadConflictError";
  }
}

export class LeadValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "LeadValidationError";
  }
}

export class LeadNotFoundError extends Error {
  readonly status = 404;
  constructor(message = "Lead not found") {
    super(message);
    this.name = "LeadNotFoundError";
  }
}
