import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { getDemoPricing } from "@/lib/enrollment/settings";
import { demoUsage, formatDemoBookingNumber, quoteDemo } from "@/lib/demo-bookings/pricing";

/** The lead page's "Enrollment & paid demos" panel. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("leads.read");
    const { id } = await params;
    const [lead, bookings, { config }] = await Promise.all([
      prisma.counsellingRequest.findUnique({
        where: { id },
        select: {
          classGroup: true,
          selectedPlan: true,
          classesPerWeek: true,
          preferredDays: true,
          preferredTimeBands: true,
          academicPerformance: true,
          learningChallenges: true,
          studentDob: true,
          state: true,
          enrollmentSubmittedAt: true,
          convertedStudent: { select: { studentCode: true } },
        },
      }),
      prisma.demoBooking.findMany({
        where: { leadId: id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          bookingNumber: true,
          tier: true,
          status: true,
          feeMinor: true,
          currency: true,
          paidAt: true,
          refundedAt: true,
          createdAt: true,
          payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } },
        },
      }),
      getDemoPricing(),
    ]);
    if (!lead) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    const settled = bookings.filter((b) => b.status !== "PAYMENT_PENDING");
    const paidTotalMinor = bookings.filter((b) => b.paidAt && !b.refundedAt).reduce((sum, b) => sum + b.feeMinor, 0);
    return NextResponse.json({
      enrollment: lead,
      bookings: bookings.map((b) => ({ ...b, number: formatDemoBookingNumber(b.bookingNumber) })),
      usage: demoUsage(config, bookings),
      paidTotalMinor,
      nextQuote: quoteDemo(config, settled),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
