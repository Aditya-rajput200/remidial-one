import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { listMyReevaluations, requestReevaluation } from "@/lib/assessment/reevaluation";

const bodySchema = z.object({
  questionAttemptId: z.string().min(1),
  reason: z.string().trim().min(10, "Tell your teacher what to look at again (at least a sentence).").max(1000),
});

export async function GET() {
  try {
    const user = await requireRole("STUDENT");
    return NextResponse.json({ requests: await listMyReevaluations(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Ask for a re-check of a teacher-marked written answer on a published result. */
export async function POST(request: Request) {
  try {
    const user = await requireRole("STUDENT");
    if (!checkRateLimit(`reevaluation:${user.id}`, 10, 24 * 60 * 60 * 1000)) throw new RateLimitedError();
    const body = bodySchema.parse(await request.json());
    const created = await requestReevaluation(user.id, body.questionAttemptId, body.reason);
    return NextResponse.json({ request: { id: created.id, status: created.status } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
