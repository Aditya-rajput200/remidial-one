import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";
import { bookingForToken, DemoPaymentUnavailableError, ensureDemoPaymentLink } from "@/lib/demo-bookings/service";

/** Pay / retry payment for an unpaid booking. The amount is re-derived on the server. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`enroll-demo-pay:${ip}`, 20, 60 * 60 * 1000)) throw new RateLimitedError();
    const { id } = await params;
    const { t } = z.object({ t: z.string().min(20).max(200) }).parse(await request.json());
    const booking = await bookingForToken(id, t);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const link = await ensureDemoPaymentLink(booking.id, t);
    return NextResponse.json(link);
  } catch (error) {
    if (error instanceof DemoPaymentUnavailableError) return NextResponse.json({ error: error.message }, { status: 503 });
    return errorResponse(error);
  }
}
