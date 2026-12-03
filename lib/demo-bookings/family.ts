import "server-only";
import { prisma } from "@/lib/db/prisma";
import { getDemoPricing } from "@/lib/enrollment/settings";
import { formatClassTime } from "@/lib/time/platform";
import { DEMO_BOOKING_STATUS_LABEL, demoUsage, formatDemoBookingNumber, quoteDemo } from "./pricing";

/**
 * What a family sees on their booking status page (/enroll/demo/[id]?t=…).
 * Built only from our own records — arriving from Razorpay is never proof of
 * payment. No staff notes, no internal ids beyond the booking's own.
 */
export async function familyBookingView(bookingId: string) {
  const b = await prisma.demoBooking.findUniqueOrThrow({
    where: { id: bookingId },
    select: {
      id: true,
      bookingNumber: true,
      status: true,
      tier: true,
      feeMinor: true,
      currency: true,
      subjects: true,
      paidAt: true,
      refundedAt: true,
      createdAt: true,
      pricingSnapshot: true,
      payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, failureReason: true } },
      demoClass: {
        select: { scheduledAt: true, durationMinutes: true, meetingUrl: true, status: true, mentor: { select: { user: { select: { name: true } } } } },
      },
      lead: { select: { id: true, studentName: true, parentName: true, phone: true, selectedPlan: true } },
    },
  });
  const [{ config }, siblings] = await Promise.all([
    getDemoPricing(),
    prisma.demoBooking.findMany({
      where: { leadId: b.lead.id },
      select: { id: true, tier: true, status: true, feeMinor: true, paidAt: true, refundedAt: true },
    }),
  ]);
  const usage = demoUsage(config, siblings);
  const hasPending = siblings.some((s) => s.status === "PAYMENT_PENDING" && s.id !== b.id);
  const next = quoteDemo(config, siblings.filter((s) => s.status !== "PAYMENT_PENDING"));
  const plan = b.lead.selectedPlan as { name?: string } | null;
  const lastPayment = b.payments[0] ?? null;

  return {
    number: formatDemoBookingNumber(b.bookingNumber),
    status: b.status,
    statusLabel: DEMO_BOOKING_STATUS_LABEL[b.status],
    feeMinor: b.feeMinor,
    currency: b.currency,
    explanation: String((b.pricingSnapshot as { explanation?: string } | null)?.explanation ?? ""),
    paid: Boolean(b.paidAt),
    refunded: Boolean(b.refundedAt),
    lastPaymentFailed: lastPayment?.status === "FAILED" ? (lastPayment.failureReason ?? "The payment didn't go through.") : null,
    subjects: b.subjects,
    studentName: b.lead.studentName,
    parentFirstName: (b.lead.parentName || "").split(" ")[0] || null,
    phone: b.lead.phone,
    planName: plan?.name ?? null,
    scheduled:
      b.demoClass && b.demoClass.status === "SCHEDULED"
        ? {
            when: formatClassTime(b.demoClass.scheduledAt),
            durationMinutes: b.demoClass.durationMinutes,
            teacher: b.demoClass.mentor.user.name.split(" ")[0],
            meetingUrl: b.demoClass.meetingUrl,
          }
        : null,
    usage: { used: usage.used, includedRemaining: usage.includedRemaining, includedDemos: config.includedDemos },
    another: hasPending
      ? { ok: false as const, reason: "Please complete the payment for your other booking first." }
      : next.ok
        ? { ok: true as const, feeMinor: next.feeMinor, currency: next.currency, explanation: next.explanation }
        : { ok: false as const, reason: next.reason },
  };
}
