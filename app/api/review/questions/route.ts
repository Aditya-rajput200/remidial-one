import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listReviewQueue } from "@/lib/questionbank/review";

const querySchema = z.object({ status: z.enum(["PENDING_REVIEW", "NEEDS_CHANGES"]).default("PENDING_REVIEW") });

/**
 * Reviewer queue (questions.review). Teacher-only data: full answer keys,
 * rubric and the last approved version for comparison. `canDecide` is false
 * on the reviewer's own submissions — they're listed but can't be decided.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const { status } = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    return NextResponse.json({ items: await listReviewQueue(user, { status }) });
  } catch (error) {
    return errorResponse(error);
  }
}
