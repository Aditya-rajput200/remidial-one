import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { cancelClass, rescheduleClass } from "@/lib/classes/scheduling";
import { updateClassSchema } from "@/lib/validation/classes";

/**
 * Reschedules or cancels a class. Both notify the student, the teacher and
 * every approved parent, and both bump meetingTokenVersion so a join link
 * already in someone's inbox stops working.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("classes.schedule");
    const { id } = await params;
    const body = updateClassSchema.parse(await request.json());

    if (body.action === "cancel") {
      const result = await cancelClass(actor, id, body.reason);
      return NextResponse.json(result);
    }

    const result = await rescheduleClass(actor, id, {
      scheduledAt: body.scheduledAt,
      durationMinutes: body.durationMinutes,
      reason: body.reason,
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
