import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { requestPayment } from "@/lib/payments/packages";

/**
 * Creates (or returns) the payment link for a package and emails the payer.
 * Idempotent in practice: a live link for the same amount is reused rather
 * than a second payable link being created — see lib/payments/packages.ts.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("payments.request");
    const { id } = await params;
    const result = await requestPayment(actor, id);
    return NextResponse.json(result, { status: result.reused ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
