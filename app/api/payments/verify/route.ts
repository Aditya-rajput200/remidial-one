import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireUser } from "@/lib/auth/rbac";
import { verifySchema } from "@/lib/validation/billing";
import { verifyCheckoutPayment } from "@/lib/billing/checkout";

export const runtime = "nodejs";

/** checkout.js success handler → signature + provider verification → activation. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = verifySchema.parse(await request.json());
    const result = await verifyCheckoutPayment(user, {
      orderId: body.razorpay_order_id,
      providerPaymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
