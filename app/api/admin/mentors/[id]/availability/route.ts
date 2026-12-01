import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { setTeacherAvailability } from "@/lib/teachers/availability";
import { adminAvailabilitySchema } from "@/lib/validation/teachers";

// Admin/counsellor edit of a teacher's weekly windows, time zone and caps.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("classes.schedule");
    const { id } = await params;
    const body = adminAvailabilitySchema.parse(await request.json());
    await setTeacherAvailability(actor.id, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
