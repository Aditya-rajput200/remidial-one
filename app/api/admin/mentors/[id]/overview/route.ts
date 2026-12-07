import { NextRequest, NextResponse } from "next/server";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getTeacherOverview } from "@/lib/teachers/queries";

// Everything the teacher detail page shows: profile, availability + caps,
// leave, assigned students, class performance and reviews.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requirePermission("mentors.read");
    const { id } = await params;
    const overview = await getTeacherOverview(id);
    if (!overview) return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
    const [canSchedule, canSuspend, canManagePublicProfile] = await Promise.all([
      userHasPermission(viewer, "classes.schedule"),
      userHasPermission(viewer, "mentors.suspend"),
      userHasPermission(viewer, "mentors.approve"),
    ]);
    return NextResponse.json({ ...overview, can: { editAvailability: canSchedule, suspend: canSuspend, managePublicProfile: canManagePublicProfile } });
  } catch (error) {
    return errorResponse(error);
  }
}
