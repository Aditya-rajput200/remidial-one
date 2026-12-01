import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { capacityReport } from "@/lib/teachers/queries";

// Teacher capacity vs student demand per class band × subject, computed from
// live teacher records, active subject enrolments and open leads.
export async function GET() {
  try {
    await requirePermission("mentors.read");
    return NextResponse.json(await capacityReport());
  } catch (error) {
    return errorResponse(error);
  }
}
