import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireUser } from "@/lib/auth/rbac";
import { assertCanViewStudentBilling, paymentDetail } from "@/lib/billing/queries";
import { BillingNotFoundError } from "@/lib/billing/errors";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const p = await paymentDetail(id);
    if (!p.studentPackage) throw new BillingNotFoundError("Payment not found");
    const viewer = await assertCanViewStudentBilling(user, p.studentPackage.studentId);
    // Families see the history, not provider internals.
    return NextResponse.json({ payment: viewer === "staff" ? p : { ...p, payer: undefined, providerOrderId: undefined } });
  } catch (error) {
    return errorResponse(error);
  }
}
