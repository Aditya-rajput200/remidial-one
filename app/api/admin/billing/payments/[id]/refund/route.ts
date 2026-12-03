import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { refundSchema } from "@/lib/validation/billing";
import { initiateRefund } from "@/lib/billing/refunds";

export const runtime = "nodejs";

/** Issues a Razorpay refund and reverses unused credits. payments.refund (SUPER_ADMIN by default). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("payments.refund");
    const input = refundSchema.parse(await request.json());
    const result = await initiateRefund({
      actorId: actor.id,
      paymentId: (await params).id,
      amountMinor: input.amount,
      creditsToReverse: input.creditsToReverse,
      reason: input.reason,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
