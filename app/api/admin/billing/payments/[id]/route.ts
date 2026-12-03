import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { paymentDetail } from "@/lib/billing/queries";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("payments.read");
    return NextResponse.json({ payment: await paymentDetail((await params).id) });
  } catch (error) {
    return errorResponse(error);
  }
}
