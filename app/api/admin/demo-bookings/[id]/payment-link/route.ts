import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { DemoPaymentUnavailableError, ensureDemoPaymentLink, rotateBookingToken, statusUrlFor } from "@/lib/demo-bookings/service";

/**
 * Staff "send payment link again": issues a fresh status link (the old one
 * stops working) and returns a payable link — the live one if still valid,
 * otherwise a new one at the current price — to share with the family.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("demos.manage");
    const { id } = await params;
    const token = await rotateBookingToken(id);
    const link = await ensureDemoPaymentLink(id, token, actor);
    return NextResponse.json({ ...link, statusUrl: statusUrlFor(id, token) });
  } catch (error) {
    if (error instanceof DemoPaymentUnavailableError) return NextResponse.json({ error: error.message }, { status: 503 });
    return errorResponse(error);
  }
}
