import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { adminEarningsByTeacher } from "@/lib/billing/queries";

/** Recognised revenue and the teacher/platform split per teacher (payout settlement lives in /admin/finance). */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("billing.reconcile");
    const sp = request.nextUrl.searchParams;
    const from = sp.get("from") ? new Date(sp.get("from")!) : undefined;
    const to = sp.get("to") ? new Date(sp.get("to")!) : undefined;
    return NextResponse.json({ teachers: await adminEarningsByTeacher(from, to) });
  } catch (error) {
    return errorResponse(error);
  }
}
