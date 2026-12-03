import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireUser } from "@/lib/auth/rbac";
import { assertCanViewStudentBilling, billingOverview } from "@/lib/billing/queries";
import { resolveStudentRef } from "@/lib/billing/studentRef";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const studentId = await resolveStudentRef(user, request.nextUrl.searchParams.get("studentId") ?? "me");
    const viewer = await assertCanViewStudentBilling(user, studentId);
    const { payments } = await billingOverview(studentId, viewer);
    return NextResponse.json({ payments });
  } catch (error) {
    return errorResponse(error);
  }
}
