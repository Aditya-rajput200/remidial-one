import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { commitPracticeItem } from "@/lib/assessment/attempt";

/**
 * Practice mode "Check answer": locks this item's saved answer, scores it and
 * returns the key + explanation. Refused on FORMAL tests, where answers stay
 * hidden until the result (lib/assessment/attempt.ts commitPracticeItem).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ attemptId: string; moduleQuestionId: string }> }) {
  try {
    const user = await requireRole("STUDENT");
    const { attemptId, moduleQuestionId } = await params;
    return NextResponse.json({ reveal: await commitPracticeItem(attemptId, moduleQuestionId, user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
