import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";
import { bookingForToken } from "@/lib/demo-bookings/service";
import { familyBookingView } from "@/lib/demo-bookings/family";

// Family status page data. Authorised by the booking's status-link token
// (only its SHA-256 is stored); a wrong token is a plain 404.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`enroll-demo-view:${ip}`, 120, 60 * 60 * 1000)) throw new RateLimitedError();
    const { id } = await params;
    const booking = await bookingForToken(id, request.nextUrl.searchParams.get("t") ?? "");
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    return NextResponse.json(await familyBookingView(booking.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
