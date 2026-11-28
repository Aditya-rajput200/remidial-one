import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listReportsDue } from "@/lib/classes/reports";

/** Classes the signed-in teacher has taught (or should have) without filing a report. */
export async function GET() {
  try {
    const user = await requireRole("MENTOR");
    return NextResponse.json({ classes: await listReportsDue(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
