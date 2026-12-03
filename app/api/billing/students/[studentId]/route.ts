import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireUser } from "@/lib/auth/rbac";
import { assertCanViewStudentBilling, billingOverview } from "@/lib/billing/queries";
import { resolveStudentRef } from "@/lib/billing/studentRef";

/** Fee overview for one child (parent), oneself ("me", student) or any student (payments.read). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireUser();
    const studentId = await resolveStudentRef(user, (await params).studentId);
    const viewer = await assertCanViewStudentBilling(user, studentId);
    return NextResponse.json(await billingOverview(studentId, viewer));
  } catch (error) {
    return errorResponse(error);
  }
}
