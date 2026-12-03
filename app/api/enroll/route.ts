import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";
import { enrollmentSchema } from "@/lib/validation/enrollment";
import { submitEnrollment } from "@/lib/enrollment/service";
import { createDemoBooking, DemoPaymentUnavailableError, ensureDemoPaymentLink } from "@/lib/demo-bookings/service";
import { LeadValidationError } from "@/lib/leads/errors";
import { formatLeadNumber } from "@/lib/leads/stages";

/**
 * Public enrollment submission (/enroll). Unauthenticated by design, so
 * rate-limited by IP with a honeypot, like the other public forms. Saves the
 * lead first; a demo booking (and its payment link) is attempted after, so a
 * payment-side problem never loses the family's details.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`enroll:${ip}`, 8, 60 * 60 * 1000)) throw new RateLimitedError();

    const body = enrollmentSchema.parse(await request.json());
    if (body.website) return NextResponse.json({ ok: true }, { status: 201 });

    const lead = await submitEnrollment(body);
    const response: Record<string, unknown> = { ok: true, leadNumber: formatLeadNumber(lead.leadNumber) };

    if (body.bookDemo) {
      try {
        const booking = await createDemoBooking(null, {
          leadId: lead.leadId,
          subjects: body.subjects,
          preferredNote: body.demoNote,
          source: `enroll:${body.source}`,
        });
        const demo: Record<string, unknown> = {
          bookingNumber: booking.bookingNumber,
          statusUrl: booking.statusUrl,
          feeMinor: booking.feeMinor,
          currency: booking.currency,
          explanation: booking.explanation,
          payUrl: null,
        };
        if (booking.feeMinor > 0) {
          try {
            const link = await ensureDemoPaymentLink(booking.bookingId, booking.rawToken);
            demo.payUrl = link.payUrl;
            demo.feeMinor = link.feeMinor;
          } catch (error) {
            if (error instanceof DemoPaymentUnavailableError || error instanceof LeadValidationError) demo.paymentError = error.message;
            else throw error;
          }
        }
        response.demo = demo;
      } catch (error) {
        // The enrollment itself is saved; tell the family why the demo wasn't.
        if (error instanceof LeadValidationError) response.demoError = error.message;
        else {
          console.error("[enroll] demo booking failed after the lead was saved", error);
          response.demoError = "Your details are saved, but we couldn't book the demo just now. Our team will call you.";
        }
      }
    }
    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
