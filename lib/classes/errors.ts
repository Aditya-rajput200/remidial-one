// Kept out of lib/classes/scheduling.ts (which is "server-only") so
// lib/api/respond.ts can map these to status codes — same reason as
// lib/students/errors.ts.

/** The requirement, teacher or time is not schedulable. */
export class SchedulingValidationError extends Error {
  readonly status = 400;
}

/**
 * The teacher or student already has a class overlapping that slot. 409 so a
 * client can tell "your request was wrong" from "someone else got there
 * first", and the message lists every clashing date.
 */
export class SchedulingConflictError extends Error {
  readonly status = 409;
}
