import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { userHasPermission } from "@/lib/auth/rbac";
import { cancelDemo } from "@/lib/demos/service";
import { LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";
import { cancelPaymentLink } from "@/lib/payments/razorpay";
import { getDemoPricing } from "@/lib/enrollment/settings";
import type { Prisma } from "@/lib/generated/prisma/client";
import { demoUsage, formatDemoBookingNumber, quoteDemo } from "./pricing";

type Actor = { id: string };

export const DEMO_BOOKING_STATUSES = [
  "PAYMENT_PENDING",
  "AWAITING_COUNSELLOR",
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export type DemoBookingStatusFilter = (typeof DEMO_BOOKING_STATUSES)[number];

export type DemoBookingListFilters = {
  status?: DemoBookingStatusFilter;
  payment?: "paid" | "unpaid" | "free" | "refunded";
  counselor?: "me" | "unassigned" | string;
  q?: string;
  viewerId: string;
  limit: number;
  offset: number;
};

function buildWhere(f: DemoBookingListFilters): Prisma.DemoBookingWhereInput {
  const and: Prisma.DemoBookingWhereInput[] = [];
  if (f.status) and.push({ status: f.status });
  if (f.payment === "paid") and.push({ paidAt: { not: null }, refundedAt: null });
  if (f.payment === "unpaid") and.push({ paidAt: null, feeMinor: { gt: 0 } });
  if (f.payment === "free") and.push({ feeMinor: 0 });
  if (f.payment === "refunded") and.push({ refundedAt: { not: null } });
  if (f.counselor === "me") and.push({ assignedCounselorId: f.viewerId });
  else if (f.counselor === "unassigned") and.push({ assignedCounselorId: null });
  else if (f.counselor) and.push({ assignedCounselorId: f.counselor });
  if (f.q) {
    const q = f.q.trim();
    const n = Number(q.replace(/^(DB|L)-?/i, ""));
    and.push({
      OR: [
        { lead: { studentName: { contains: q, mode: "insensitive" } } },
        { lead: { parentName: { contains: q, mode: "insensitive" } } },
        { lead: { phone: { contains: q.replace(/\s/g, "") } } },
        { lead: { email: { contains: q, mode: "insensitive" } } },
        ...(Number.isInteger(n) && n > 0 ? [{ bookingNumber: n }, { lead: { leadNumber: n } }] : []),
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

const listSelect = {
  id: true,
  bookingNumber: true,
  tier: true,
  feeMinor: true,
  currency: true,
  status: true,
  subjects: true,
  source: true,
  paidAt: true,
  refundedAt: true,
  createdAt: true,
  assignedCounselor: { select: { id: true, name: true } },
  demoClass: { select: { id: true, scheduledAt: true, status: true, rescheduledFromId: true, mentor: { select: { user: { select: { name: true } } } } } },
  lead: {
    select: {
      id: true,
      leadNumber: true,
      studentName: true,
      parentName: true,
      phone: true,
      whatsapp: true,
      email: true,
      classBand: true,
      board: true,
      selectedPlan: true,
      stage: true,
    },
  },
  payments: { orderBy: { createdAt: "desc" as const }, take: 1, select: { status: true, failureReason: true } },
} satisfies Prisma.DemoBookingSelect;

export async function listDemoBookings(f: DemoBookingListFilters) {
  const where = buildWhere(f);
  const [rows, total, counts] = await Promise.all([
    prisma.demoBooking.findMany({ where, select: listSelect, orderBy: { createdAt: "desc" }, take: f.limit, skip: f.offset }),
    prisma.demoBooking.count({ where }),
    prisma.demoBooking.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return {
    bookings: rows.map((r) => ({ ...r, number: formatDemoBookingNumber(r.bookingNumber), rescheduled: Boolean(r.demoClass?.rescheduledFromId) })),
    total,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<DemoBookingStatusFilter, number>>,
  };
}

/** Full record for the detail panel: booking, family, payments, the lead's allowance. */
export async function getDemoBookingDetail(id: string) {
  const b = await prisma.demoBooking.findUnique({
    where: { id },
    select: {
      ...listSelect,
      preferredNote: true,
      internalNotes: true,
      cancelledAt: true,
      cancelReason: true,
      pricingSnapshot: true,
      demoClassId: true,
      payments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          amountMinor: true,
          currency: true,
          status: true,
          providerLinkUrl: true,
          providerPaymentId: true,
          failureReason: true,
          verifiedAt: true,
          refundedMinor: true,
          createdAt: true,
        },
      },
      lead: {
        select: {
          id: true,
          leadNumber: true,
          studentName: true,
          parentName: true,
          phone: true,
          whatsapp: true,
          email: true,
          classBand: true,
          board: true,
          school: true,
          city: true,
          state: true,
          subjects: true,
          selectedPlan: true,
          classesPerWeek: true,
          preferredDays: true,
          preferredTime: true,
          stage: true,
          convertedStudent: { select: { studentCode: true } },
        },
      },
    },
  });
  if (!b) throw new LeadNotFoundError("Demo booking not found");

  const [{ config }, siblings] = await Promise.all([
    getDemoPricing(),
    prisma.demoBooking.findMany({
      where: { leadId: b.lead.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, bookingNumber: true, tier: true, status: true, feeMinor: true, paidAt: true, refundedAt: true, createdAt: true },
    }),
  ]);
  const usage = demoUsage(config, siblings);
  const next = quoteDemo(config, siblings.filter((s) => s.status !== "PAYMENT_PENDING"));
  return {
    ...b,
    number: formatDemoBookingNumber(b.bookingNumber),
    rescheduled: Boolean(b.demoClass?.rescheduledFromId),
    usage,
    nextQuote: next,
    history: siblings.map((s) => ({ ...s, number: formatDemoBookingNumber(s.bookingNumber) })),
  };
}

export async function updateDemoBooking(
  actor: Actor,
  id: string,
  patch: { assignedCounselorId?: string | null; internalNotes?: string | null },
) {
  const before = await prisma.demoBooking.findUnique({
    where: { id },
    select: { assignedCounselorId: true, bookingNumber: true, lead: { select: { studentName: true } } },
  });
  if (!before) throw new LeadNotFoundError("Demo booking not found");

  if (patch.assignedCounselorId) {
    const user = await prisma.user.findUnique({ where: { id: patch.assignedCounselorId }, select: { id: true, role: true, status: true } });
    if (!user || user.status !== "ACTIVE" || !(await userHasPermission(user, "demos.manage"))) {
      throw new LeadValidationError("Choose an active staff member who can manage demos.");
    }
  }

  await prisma.demoBooking.update({
    where: { id },
    data: {
      ...(patch.assignedCounselorId !== undefined ? { assignedCounselorId: patch.assignedCounselorId } : {}),
      ...(patch.internalNotes !== undefined ? { internalNotes: patch.internalNotes } : {}),
    },
  });
  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_BOOKING_UPDATED,
    resourceType: "DemoBooking",
    resourceId: id,
    metadata: {
      ...(patch.assignedCounselorId !== undefined ? { assignedCounselorId: patch.assignedCounselorId, previous: before.assignedCounselorId } : {}),
      ...(patch.internalNotes !== undefined ? { notesChanged: true } : {}),
    },
  });
  if (patch.assignedCounselorId && patch.assignedCounselorId !== before.assignedCounselorId && patch.assignedCounselorId !== actor.id) {
    await createNotification({
      userId: patch.assignedCounselorId,
      type: "GENERAL",
      title: `Demo booking assigned to you: ${formatDemoBookingNumber(before.bookingNumber)}`,
      body: before.lead.studentName,
      linkUrl: `/admin/demo-bookings?open=${id}`,
    });
  }
}

/**
 * Cancels a booking. A scheduled demo is cancelled with it (emails go out as
 * usual), an open payment link is withdrawn, and the booking's place in the
 * included allowance is given back. A fee already paid is NOT refunded from
 * here — refunds are issued in the Razorpay dashboard and recorded by webhook.
 */
export async function cancelDemoBooking(actor: Actor, id: string, reason: string) {
  const b = await prisma.demoBooking.findUnique({
    where: { id },
    select: { status: true, demoClassId: true, demoClass: { select: { status: true } }, payments: { where: { status: { in: ["CREATED", "PENDING"] } }, select: { id: true, providerLinkId: true } } },
  });
  if (!b) throw new LeadNotFoundError("Demo booking not found");
  if (b.status === "CANCELLED") throw new LeadValidationError("This booking is already cancelled.");
  if (b.status === "COMPLETED" || b.status === "NO_SHOW") throw new LeadValidationError("This demo has already happened.");

  if (b.demoClassId && b.demoClass?.status === "SCHEDULED") {
    await cancelDemo(actor, b.demoClassId, reason);
  }
  for (const p of b.payments) {
    if (p.providerLinkId) await cancelPaymentLink(p.providerLinkId).catch(() => undefined);
    await prisma.payment.updateMany({ where: { id: p.id, status: { in: ["CREATED", "PENDING"] } }, data: { status: "FAILED", failureReason: "Booking cancelled." } });
  }
  const updated = await prisma.demoBooking.updateMany({
    where: { id, status: { notIn: ["CANCELLED", "COMPLETED", "NO_SHOW"] } },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
  });
  if (updated.count === 0) throw new LeadValidationError("This booking changed while you were editing it. Reload and try again.");

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_BOOKING_CANCELLED,
    resourceType: "DemoBooking",
    resourceId: id,
    metadata: { reason, previousStatus: b.status },
  });
}

/** Counsellors who can be assigned (holders of demos.manage), for the picker. */
export async function demoCounselorOptions() {
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", role: { in: ["SUPER_ADMIN", "ADMIN", "COUNSELOR"] } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
  const out: { id: string; name: string }[] = [];
  for (const u of users) if (await userHasPermission(u, "demos.manage")) out.push({ id: u.id, name: u.name });
  return out;
}
