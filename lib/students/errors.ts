// Kept out of lib/students/onboarding.ts (which is "server-only" and pulls in
// Prisma) so lib/api/respond.ts can map these to status codes without every
// route that imports it dragging the onboarding graph along.

/** An email already belongs to an account that can't take this role. */
export class OnboardingConflictError extends Error {
  readonly status = 409;
}

/** A referenced subject/teacher/counsellor is missing or not assignable. */
export class OnboardingValidationError extends Error {
  readonly status = 400;
}
