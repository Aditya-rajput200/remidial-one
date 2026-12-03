import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { parsePagination } from "@/lib/api/pagination";
import { DEMO_BOOKING_STATUSES, demoCounselorOptions, listDemoBookings, type DemoBookingStatusFilter } from "@/lib/demo-bookings/admin";
import { createDemoBooking, DemoPaymentUnavailableError, ensureDemoPaymentLink } from "@/lib/demo-bookings/service";

export async function GET(request: NextRequest) {
  try {
    const viewer = await requirePermission("leads.read");
    const sp = request.nextUrl.searchParams;
    const { limit, offset } = parsePagination(sp);
    const status = (DEMO_BOOKING_STATUSES as readonly string[]).includes(sp.get("status") ?? "") ? (sp.get("status") as DemoBookingStatusFilter) : undefined;
    const payment = (["paid", "unpaid", "free", "refunded"] as const).find((p) => p === sp.get("payment"));
    const result = await listDemoBookings({
      status,
      payment,
      counselor: sp.get("counselor") || undefined,
      q: sp.get("q")?.trim() || undefined,
      viewerId: viewer.id,
      limit,
      offset,
    });
    const counselors = sp.get("withOptions") ? await demoCounselorOptions() : undefined;
    return NextResponse.json({ ...result, limit, offset, counselors });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  leadId: z.string().min(1),
  subjects: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  preferredNote: z.string().trim().max(300).optional().nullable(),
});

/** Staff books a demo for a lead (e.g. a phoned-in family). Same pricing engine. */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("demos.manage");
    const body = createSchema.parse(await request.json());
    const booking = await createDemoBooking(actor, {
      leadId: body.leadId,
      subjects: body.subjects,
      preferredNote: body.preferredNote ?? null,
      source: "admin",
    });
    let payUrl: string | null = null;
    let paymentError: string | null = null;
    if (booking.feeMinor > 0) {
      try {
        payUrl = (await ensureDemoPaymentLink(booking.bookingId, booking.rawToken, actor)).payUrl;
      } catch (error) {
        if (error instanceof DemoPaymentUnavailableError) paymentError = error.message;
        else throw error;
      }
    }
    return NextResponse.json(
      { bookingId: booking.bookingId, statusUrl: booking.statusUrl, payUrl, paymentError, feeMinor: booking.feeMinor, explanation: booking.explanation },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
