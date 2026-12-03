import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { UnauthenticatedError, ForbiddenError } from "@/lib/auth/errors";
import { RateLimitedError } from "@/lib/security/rate-limit";
import { StructureLockedError } from "@/lib/assessment/lifecycle";
import { AttemptStateError } from "@/lib/assessment/errors";
import { OnboardingConflictError, OnboardingValidationError } from "@/lib/students/errors";
import { SchedulingConflictError, SchedulingValidationError } from "@/lib/classes/errors";
import { LeadConflictError, LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";
import {
  CurriculumConflictError,
  CurriculumNotFoundError,
  CurriculumStorageMissingError,
  CurriculumValidationError,
} from "@/lib/curriculum/errors";
import { QuestionBankConflictError, QuestionBankValidationError } from "@/lib/questionbank/errors";
import {
  BillingNotFoundError,
  BillingStateError,
  BillingStorageMissingError,
  BillingValidationError,
  isMissingBillingTable,
} from "@/lib/billing/errors";
import { PaymentStateError, PaymentValidationError } from "@/lib/payments/errors";
import { RazorpayApiError, RazorpayNotConfiguredError } from "@/lib/payments/razorpay-errors";

/**
 * Converts a thrown error from a route handler into a safe JSON response.
 * Never leaks internal error messages for unexpected (500) failures.
 */
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof UnauthenticatedError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Invalid request", issues: error.issues.map((i) => ({ path: i.path, message: i.message })) },
      { status: 400 },
    );
  }
  if (error instanceof RateLimitedError) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }
  if (error instanceof StructureLockedError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof AttemptStateError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  // Onboarding errors carry a message written for the counsellor on screen
  // (which teacher, which email clashes) — safe and necessary to surface.
  if (error instanceof OnboardingConflictError || error instanceof OnboardingValidationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  // Scheduling messages name the clashing dates and people, which is the
  // whole point of them — the counsellor has to know what to move.
  if (error instanceof SchedulingConflictError || error instanceof SchedulingValidationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  // Lead/demo/query messages name the duplicate or the missing field.
  if (error instanceof LeadConflictError) {
    return NextResponse.json({ error: error.message, existingId: error.existingId }, { status: error.status });
  }
  if (error instanceof LeadValidationError || error instanceof LeadNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  // Curriculum messages name the chapter/syllabus and the rule that blocked
  // the edit; the storage-missing one tells the operator which migration to run.
  if (
    error instanceof CurriculumValidationError ||
    error instanceof CurriculumConflictError ||
    error instanceof CurriculumNotFoundError ||
    error instanceof CurriculumStorageMissingError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  // Question-bank messages tell the author what to fix; conflicts carry the
  // clashing questions (exact duplicates) so the UI can link them.
  if (error instanceof QuestionBankValidationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof QuestionBankConflictError) {
    return NextResponse.json({ error: error.message, related: error.related }, { status: error.status });
  }

  // Billing / payment messages say what to fix ("already paid", "promo code
  // expired", "migration pending") and never echo secrets.
  if (
    error instanceof BillingValidationError ||
    error instanceof BillingNotFoundError ||
    error instanceof BillingStateError ||
    error instanceof BillingStorageMissingError ||
    error instanceof PaymentValidationError ||
    error instanceof PaymentStateError ||
    error instanceof RazorpayNotConfiguredError ||
    error instanceof RazorpayApiError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (isMissingBillingTable(error)) {
    const missing = new BillingStorageMissingError();
    return NextResponse.json({ error: missing.message }, { status: missing.status });
  }

  console.error(error);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}
