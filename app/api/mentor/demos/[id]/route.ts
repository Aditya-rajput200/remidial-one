import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordTeacherDemoFeedback } from "@/lib/demos/service";
import { teacherDemoFeedbackSchema } from "@/lib/validation/demos";

// The demo's own teacher records their feedback (after the start time).
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR");
    const { id } = await params;
    const body = teacherDemoFeedbackSchema.parse(await request.json());
    await recordTeacherDemoFeedback(user.id, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
