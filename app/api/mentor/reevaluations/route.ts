import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listReevaluationsForEducator } from "@/lib/assessment/reevaluation";

/** Open and accepted re-evaluation requests on the caller's tests (all tests for assessments.moderate). */
export async function GET() {
  try {
    const user = await requireRole("MENTOR", "ADMIN", "SUPER_ADMIN");
    return NextResponse.json({ requests: await listReevaluationsForEducator(user) });
  } catch (error) {
    return errorResponse(error);
  }
}
