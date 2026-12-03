import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { FinanceConflictError, FinanceNotFoundError, FinanceValidationError, rethrowSetup } from "@/lib/finance/errors";
import { assertPeriodsOpen } from "@/lib/finance/periodLock";
import { monthRange, type DateRange } from "@/lib/finance/periods";
import type { TeacherPayoutStatus } from "@/lib/generated/prisma/enums";

/**
 * Teacher analytics read TeacherEarning (written by the class-credit ledger in
 * the same transaction as each credit deduction — lib/billing) and the
 * TeacherPayout settlement records owned here.
 *
 * Accrued ≠ paid: earnings are the liability as classes are delivered; a
 * payout is the cash that settles it. Neither is a platform expense — the
 * teacher's share was never platform revenue — so nothing is counted twice.
 */
const sumBy = <T>(rows: T[], pick: (r: T) => number) => rows.reduce((s, r) => s + pick(r), 0);

export async function teacherList(range: DateRange) {
  try {
    const mentors = await prisma.mentorProfile.findMany({
      where: {
        OR: [
          { status: { in: ["ACTIVE", "VERIFIED"] } },
          { teacherEarnings: { some: {} } },
          { bookings: { some: { scheduledAt: { gte: range.from, lt: range.to } } } },
        ],
      },
      select: {
        id: true,
        teacherCode: true,
        status: true,
        user: { select: { name: true } },
        requirements: { where: { status: "ACTIVE" }, select: { studentId: true } },
      },
    });
    const ids = mentors.map((m) => m.id);
    const [bookingStats, hours, activeStudents, earningsRange, earningsAll, payouts] = await Promise.all([
      prisma.booking.groupBy({
        by: ["mentorId", "status"],
        where: { mentorId: { in: ids }, scheduledAt: { gte: range.from, lt: range.to }, status: { not: "RESCHEDULED" } },
        _count: { _all: true },
      }),
      prisma.booking.groupBy({
        by: ["mentorId"],
        where: { mentorId: { in: ids }, status: "COMPLETED", scheduledAt: { gte: range.from, lt: range.to } },
        _sum: { durationMinutes: true },
      }),
      prisma.booking.groupBy({
        by: ["mentorId", "studentId"],
        where: { mentorId: { in: ids }, status: "COMPLETED", scheduledAt: { gte: range.from, lt: range.to } },
      }),
      prisma.teacherEarning.groupBy({
        by: ["mentorId"],
        where: { mentorId: { in: ids }, earnedAt: { gte: range.from, lt: range.to } },
        _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true },
      }),
      prisma.teacherEarning.groupBy({ by: ["mentorId"], where: { mentorId: { in: ids }, earnedAt: { lt: new Date() } }, _sum: { teacherAmountMinor: true } }),
      prisma.teacherPayout.findMany({ where: { mentorId: { in: ids } }, select: { mentorId: true, amountMinor: true, status: true, paidAt: true, scheduledFor: true } }),
    ]);

    const rows = mentors.map((m) => {
      const stats = bookingStats.filter((b) => b.mentorId === m.id);
      const count = (status: string) => stats.find((s) => s.status === status)?._count._all ?? 0;
      const earned = earningsRange.find((e) => e.mentorId === m.id)?._sum;
      const accruedAll = earningsAll.find((e) => e.mentorId === m.id)?._sum.teacherAmountMinor ?? 0;
      const mine = payouts.filter((p) => p.mentorId === m.id);
      const paidAll = sumBy(mine.filter((p) => p.status === "PAID"), (p) => p.amountMinor);
      const paidInRange = sumBy(
        mine.filter((p) => p.status === "PAID" && p.paidAt && p.paidAt >= range.from && p.paidAt < range.to),
        (p) => p.amountMinor,
      );
      const next = mine
        .filter((p) => ["PENDING", "APPROVED", "PROCESSING"].includes(p.status) && p.scheduledFor)
        .map((p) => p.scheduledFor!.toISOString().slice(0, 10))
        .sort()[0];
      return {
        id: m.id,
        teacherCode: m.teacherCode,
        name: m.user.name,
        status: m.status,
        assignedStudents: new Set(m.requirements.map((r) => r.studentId)).size,
        activeStudents: activeStudents.filter((a) => a.mentorId === m.id).length,
        scheduled: sumBy(stats, (s) => s._count._all),
        completed: count("COMPLETED"),
        cancelled: count("CANCELLED"),
        noShows: count("NO_SHOW"),
        teachingHours: Math.round(((hours.find((h) => h.mentorId === m.id)?._sum.durationMinutes ?? 0) / 60) * 10) / 10,
        eligibleRevenueMinor: earned?.revenueMinor ?? 0,
        teacherEarningsMinor: earned?.teacherAmountMinor ?? 0,
        platformShareMinor: earned?.platformAmountMinor ?? 0,
        payoutsPaidMinor: paidInRange,
        pendingPayoutMinor: accruedAll - paidAll,
        nextPayoutDate: next ?? null,
      };
    });
    rows.sort((a, b) => b.eligibleRevenueMinor - a.eligibleRevenueMinor || b.completed - a.completed);
    return {
      rows,
      totals: {
        eligibleRevenueMinor: sumBy(rows, (r) => r.eligibleRevenueMinor),
        teacherEarningsMinor: sumBy(rows, (r) => r.teacherEarningsMinor),
        platformShareMinor: sumBy(rows, (r) => r.platformShareMinor),
        payoutsPaidMinor: sumBy(rows, (r) => r.payoutsPaidMinor),
        pendingPayoutMinor: sumBy(rows, (r) => r.pendingPayoutMinor),
        completed: sumBy(rows, (r) => r.completed),
        teachingHours: Math.round(sumBy(rows, (r) => r.teachingHours) * 10) / 10,
      },
    };
  } catch (error) {
    rethrowSetup(error);
  }
}

/** One teacher: every earning row behind the totals, plus payout history. */
export async function teacherDetail(mentorId: string, range: DateRange) {
  try {
    const mentor = await prisma.mentorProfile.findUnique({
      where: { id: mentorId },
      select: { id: true, teacherCode: true, status: true, user: { select: { name: true, email: true } } },
    });
    if (!mentor) throw new FinanceNotFoundError("Teacher not found");
    const [earnings, payouts, unsettled] = await Promise.all([
      prisma.teacherEarning.findMany({
        where: { mentorId, earnedAt: { gte: range.from, lt: range.to } },
        orderBy: { earnedAt: "desc" },
        take: 500,
        select: {
          id: true,
          kind: true,
          earnedAt: true,
          bookingId: true,
          revenueMinor: true,
          teacherShareBps: true,
          teacherAmountMinor: true,
          platformAmountMinor: true,
          payoutId: true,
          note: true,
          studentPackage: { select: { name: true, student: { select: { studentCode: true, user: { select: { name: true } } } } } },
        },
      }),
      prisma.teacherPayout.findMany({ where: { mentorId }, orderBy: { periodMonth: "desc" } }),
      prisma.teacherEarning.aggregate({ where: { mentorId, payoutId: null }, _sum: { teacherAmountMinor: true }, _count: { _all: true } }),
    ]);
    const bookingIds = earnings.map((e) => e.bookingId).filter((v): v is string => Boolean(v));
    const bookings = await prisma.booking.findMany({
      where: { id: { in: bookingIds } },
      select: { id: true, scheduledAt: true, durationMinutes: true, status: true, subject: { select: { name: true } } },
    });
    const bookingById = new Map(bookings.map((b) => [b.id, b]));
    return {
      teacher: { id: mentor.id, name: mentor.user.name, teacherCode: mentor.teacherCode, status: mentor.status },
      calculation: {
        eligibleRevenueMinor: sumBy(earnings, (e) => e.revenueMinor),
        teacherMinor: sumBy(earnings, (e) => e.teacherAmountMinor),
        platformMinor: sumBy(earnings, (e) => e.platformAmountMinor),
        shareBpsUsed: [...new Set(earnings.map((e) => e.teacherShareBps))],
      },
      unsettled: { teacherMinor: unsettled._sum.teacherAmountMinor ?? 0, count: unsettled._count._all },
      earnings: earnings.map((e) => {
        const b = e.bookingId ? bookingById.get(e.bookingId) : undefined;
        return {
          id: e.id,
          kind: e.kind,
          earnedAt: e.earnedAt.toISOString(),
          classDate: b?.scheduledAt.toISOString() ?? null,
          subject: b?.subject.name ?? null,
          durationMinutes: b?.durationMinutes ?? null,
          student: e.studentPackage ? `${e.studentPackage.student.user.name}${e.studentPackage.student.studentCode ? ` · ${e.studentPackage.student.studentCode}` : ""}` : null,
          packageName: e.studentPackage?.name ?? null,
          revenueMinor: e.revenueMinor,
          teacherShareBps: e.teacherShareBps,
          teacherMinor: e.teacherAmountMinor,
          platformMinor: e.platformAmountMinor,
          payoutId: e.payoutId,
          note: e.note,
        };
      }),
      payouts: payouts.map(serializePayout),
    };
  } catch (error) {
    if (error instanceof FinanceNotFoundError) throw error;
    rethrowSetup(error);
  }
}

type PayoutRow = Awaited<ReturnType<typeof prisma.teacherPayout.findMany>>[number];
export function serializePayout(p: PayoutRow) {
  return {
    ...p,
    number: `PO-${String(p.payoutNumber).padStart(5, "0")}`,
    scheduledFor: p.scheduledFor?.toISOString().slice(0, 10) ?? null,
    paidAt: p.paidAt?.toISOString() ?? null,
    approvedAt: p.approvedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function listPayouts(filter: { status?: string; month?: string }) {
  const rows = await prisma.teacherPayout.findMany({
    where: { ...(filter.status && filter.status in TRANSITIONS ? { status: filter.status as TeacherPayoutStatus } : {}), ...(filter.month ? { periodMonth: filter.month } : {}) },
    orderBy: [{ periodMonth: "desc" }, { payoutNumber: "desc" }],
    take: 300,
    include: { mentor: { select: { teacherCode: true, user: { select: { name: true } } } } },
  });
  return rows.map((p) => ({ ...serializePayout(p), teacher: `${p.mentor.user.name}${p.mentor.teacherCode ? ` (${p.mentor.teacherCode})` : ""}` }));
}

/**
 * Raises the payout for a teacher-month. It settles every unsettled earning
 * dated before the month's end (so late or carried-over earnings roll into
 * the next payout instead of being lost) and stamps payoutId on them in the
 * same transaction. unique(mentorId, periodMonth) blocks a duplicate.
 */
export async function createPayout(
  actorId: string,
  input: { mentorId: string; periodMonth: string; adjustmentMinor: number; notes: string | null; scheduledFor: Date | null },
) {
  await assertPeriodsOpen(input.periodMonth);
  if (input.adjustmentMinor !== 0 && !input.notes?.trim()) throw new FinanceValidationError("A manual adjustment needs a note explaining it.");
  const end = monthRange(input.periodMonth).to;
  const payout = await prisma.$transaction(async (tx) => {
    const existing = await tx.teacherPayout.findUnique({ where: { mentorId_periodMonth: { mentorId: input.mentorId, periodMonth: input.periodMonth } } });
    if (existing) throw new FinanceConflictError(`A payout for this teacher and ${input.periodMonth} already exists (PO-${String(existing.payoutNumber).padStart(5, "0")}).`);
    const earnings = await tx.teacherEarning.findMany({
      where: { mentorId: input.mentorId, payoutId: null, earnedAt: { lt: end } },
      select: { id: true, teacherAmountMinor: true },
    });
    const accrued = sumBy(earnings, (e) => e.teacherAmountMinor);
    const amount = accrued + input.adjustmentMinor;
    if (!earnings.length && input.adjustmentMinor === 0) throw new FinanceValidationError("This teacher has no unsettled earnings up to the end of that month.");
    if (amount < 0) throw new FinanceValidationError("The payout amount can't be negative.");
    const created = await tx.teacherPayout.create({
      data: {
        mentorId: input.mentorId,
        periodMonth: input.periodMonth,
        accruedMinor: accrued,
        adjustmentMinor: input.adjustmentMinor,
        amountMinor: amount,
        notes: input.notes,
        scheduledFor: input.scheduledFor,
        createdById: actorId,
      },
    });
    // Only rows still unsettled — a concurrent payout can't double-claim one.
    const claimed = await tx.teacherEarning.updateMany({ where: { id: { in: earnings.map((e) => e.id) }, payoutId: null }, data: { payoutId: created.id } });
    if (claimed.count !== earnings.length) throw new FinanceConflictError("Some earnings were settled by another payout at the same time. Try again.");
    return created;
  });
  await recordAuditLog({
    actorId,
    action: "finance.payout.create",
    resourceType: "TeacherPayout",
    resourceId: payout.id,
    metadata: { mentorId: input.mentorId, periodMonth: input.periodMonth, accruedMinor: payout.accruedMinor, adjustmentMinor: payout.adjustmentMinor, amountMinor: payout.amountMinor },
  });
  return serializePayout(payout);
}

const TRANSITIONS: Record<TeacherPayoutStatus, TeacherPayoutStatus[]> = {
  PENDING: ["APPROVED", "ON_HOLD"],
  APPROVED: ["PROCESSING", "PAID", "ON_HOLD"],
  PROCESSING: ["PAID", "FAILED"],
  FAILED: ["PROCESSING", "ON_HOLD"],
  ON_HOLD: ["PENDING"],
  PAID: [],
};

export async function updatePayoutStatus(
  actorId: string,
  id: string,
  input: { status: TeacherPayoutStatus; reference?: string | null; method?: string | null; failureReason?: string | null; notes?: string | null; paidAt?: Date | null },
) {
  const current = await prisma.teacherPayout.findUnique({ where: { id } });
  if (!current) throw new FinanceNotFoundError("Payout not found");
  await assertPeriodsOpen(current.periodMonth);
  if (!TRANSITIONS[current.status].includes(input.status)) {
    throw new FinanceValidationError(`A ${current.status.toLowerCase()} payout can't move to ${input.status.toLowerCase()}.`);
  }
  if (input.status === "PAID" && !input.reference?.trim()) throw new FinanceValidationError("Enter the bank / UPI transfer reference to mark a payout paid.");
  if (input.status === "FAILED" && !input.failureReason?.trim()) throw new FinanceValidationError("Say why the transfer failed.");
  const updated = await prisma.teacherPayout.update({
    where: { id, status: current.status },
    data: {
      status: input.status,
      ...(input.reference !== undefined ? { reference: input.reference } : {}),
      ...(input.method !== undefined ? { method: input.method } : {}),
      ...(input.failureReason !== undefined ? { failureReason: input.failureReason } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.status === "APPROVED" ? { approvedById: actorId, approvedAt: new Date() } : {}),
      ...(input.status === "PAID" ? { paidAt: input.paidAt ?? new Date() } : {}),
    },
  });
  await recordAuditLog({
    actorId,
    action: "finance.payout.status",
    resourceType: "TeacherPayout",
    resourceId: id,
    metadata: { from: current.status, to: input.status, reference: input.reference ?? null, failureReason: input.failureReason ?? null },
  });
  return serializePayout(updated);
}
