import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";
import { callbackVerifySchema } from "@/lib/validation/enrollment";
import { bookingForToken, verifyDemoCallback } from "@/lib/demo-bookings/service";
import { familyBookingView } from "@/lib/demo-bookings/family";

/**
 * The family landed back from Razorpay. The callback parameters are checked
 * server-side (signature with the key secret, then the payment re-read from
 * Razorpay's API and the amount compared) before anything is marked paid. An
 * unverifiable callback changes nothing — the webhook settles it instead.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`enroll-demo-verify:${ip}`, 30, 60 * 60 * 1000)) throw new RateLimitedError();
    const { id } = await params;
    const body = callbackVerifySchema.parse(await request.json());
    const booking = await bookingForToken(id, body.t);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    const result = await verifyDemoCallback(booking.id, {
      paymentId: body.razorpay_payment_id,
      paymentLinkId: body.razorpay_payment_link_id,
      referenceId: body.razorpay_payment_link_reference_id,
      status: body.razorpay_payment_link_status,
      signature: body.razorpay_signature,
    });
    return NextResponse.json({ result, booking: await familyBookingView(booking.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
