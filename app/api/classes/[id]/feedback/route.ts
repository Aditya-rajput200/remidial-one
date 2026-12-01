import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getClassFeedbackState, submitClassFeedback } from "@/lib/classes/feedback";
import { classFeedbackSchema } from "@/lib/validation/teachers";

// Student → teacher feedback for one attended class (lib/classes/feedback.ts).
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("STUDENT");
    const { id } = await params;
    return NextResponse.json(await getClassFeedbackState(user.id, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("STUDENT");
    const { id } = await params;
    const body = classFeedbackSchema.parse(await request.json());
    await submitClassFeedback(user.id, id, body);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
