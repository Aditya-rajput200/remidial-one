import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { autosaveAnswer } from "@/lib/assessment/attempt";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ attemptId: string; moduleQuestionId: string }> },
) {
  try {
    const user = await requireRole("STUDENT");
    const { attemptId, moduleQuestionId } = await params;
    const body = (await request.json()) as { response?: unknown; seq?: unknown };
    // seq: the client's monotonic save counter for this question (optional for older clients).
    const seq = typeof body.seq === "number" && Number.isInteger(body.seq) && body.seq >= 0 && body.seq <= 2_147_483_647 ? body.seq : undefined;
    const result = await autosaveAnswer(attemptId, moduleQuestionId, body.response, user.id, seq);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
