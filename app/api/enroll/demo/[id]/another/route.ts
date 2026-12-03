import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";
import { anotherDemoSchema } from "@/lib/validation/enrollment";
import { bookingForToken, createDemoBooking, DemoPaymentUnavailableError, ensureDemoPaymentLink } from "@/lib/demo-bookings/service";

/**
 * Book another demo for the same child from the status page. Priced by the
 * same engine against the child's history: included demos cost nothing,
 * extra ones the configured additional fee.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`enroll-demo-another:${ip}`, 10, 60 * 60 * 1000)) throw new RateLimitedError();
    const { id } = await params;
    const body = anotherDemoSchema.parse(await request.json());
    const current = await bookingForToken(id, body.t);
    if (!current) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    const booking = await createDemoBooking(null, {
      leadId: current.leadId,
      subjects: body.subjects,
      preferredNote: body.demoNote,
      source: "enroll:status-page",
    });
    let payUrl: string | null = null;
    let paymentError: string | null = null;
    if (booking.feeMinor > 0) {
      try {
        payUrl = (await ensureDemoPaymentLink(booking.bookingId, booking.rawToken)).payUrl;
      } catch (error) {
        if (error instanceof DemoPaymentUnavailableError) paymentError = error.message;
        else throw error;
      }
    }
    return NextResponse.json({ statusUrl: booking.statusUrl, payUrl, paymentError, feeMinor: booking.feeMinor, explanation: booking.explanation }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
