import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { childOverview } from "@/lib/parents/overview";

// One child's overview for their parent: teachers, schedule, attendance,
// results and package balance. 404 unless an APPROVED link exists.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireRole("PARENT");
    const { studentId } = await params;
    return NextResponse.json(await childOverview(user.id, studentId));
  } catch (error) {
    return errorResponse(error);
  }
}
