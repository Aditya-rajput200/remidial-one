import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { percentOf } from "@/lib/finance/money";
import { compare } from "@/lib/finance/growth";
import type { DateRange } from "@/lib/finance/periods";
import { CAPTURED_STATUSES } from "@/lib/finance/engine";

/**
 * Student analytics. Definitions (also shown as tooltips in the UI):
 * - Registered: StudentProfile rows created before the range end.
 * - Active (period): ≥ 1 COMPLETED class in the range.
 * - Inactive: registered, but no completed class in the 30 days to range end.
 * - Paying (period): ≥ 1 captured payment in the range.
 * - Pending payment / exhausted / approaching expiry: current package state.
 */
const DAY = 86_400_000;

function completedIn(from: Date, to: Date): Prisma.BookingWhereInput {
  return {
    status: "COMPLETED",
    OR: [{ completedAt: { gte: from, lt: to } }, { completedAt: null, scheduledAt: { gte: from, lt: to } }],
  };
}

async function distinctStudents(where: Prisma.BookingWhereInput): Promise<Set<string>> {
  const rows = await prisma.booking.groupBy({ by: ["studentId"], where });
  return new Set(rows.map((r) => r.studentId));
}

async function payingStudents(from: Date, to: Date): Promise<Set<string>> {
  const rows = await prisma.payment.findMany({
    where: {
      status: { in: [...CAPTURED_STATUSES] },
      studentPackageId: { not: null },
      OR: [{ capturedAt: { gte: from, lt: to } }, { capturedAt: null, verifiedAt: { gte: from, lt: to } }],
    },
    select: { studentPackage: { select: { studentId: true } } },
  });
  return new Set(rows.map((r) => r.studentPackage!.studentId));
}

export async function studentKpis(range: DateRange, previous: DateRange, opts: { expiryWarningDays: number }) {
  const now = new Date();
  const asOf = range.to.getTime() < now.getTime() ? range.to : now;
  const [registered, registeredPrev, newNow, newPrev, activeNow, activePrev, active30, payingNow, payingPrev, pending, exhaustedRows, activeHolders, expiring] =
    await Promise.all([
      prisma.studentProfile.count({ where: { createdAt: { lt: range.to } } }),
      prisma.studentProfile.count({ where: { createdAt: { lt: previous.to } } }),
      prisma.studentProfile.count({ where: { createdAt: { gte: range.from, lt: range.to } } }),
      prisma.studentProfile.count({ where: { createdAt: { gte: previous.from, lt: previous.to } } }),
      distinctStudents(completedIn(range.from, range.to)),
      distinctStudents(completedIn(previous.from, previous.to)),
      distinctStudents(completedIn(new Date(asOf.getTime() - 30 * DAY), asOf)),
      payingStudents(range.from, range.to),
      payingStudents(previous.from, previous.to),
      prisma.studentPackage.groupBy({ by: ["studentId"], where: { status: "AWAITING_PAYMENT" } }),
      prisma.studentPackage.groupBy({ by: ["studentId"], where: { status: "EXHAUSTED" } }),
      prisma.studentPackage.groupBy({ by: ["studentId"], where: { status: "ACTIVE" } }),
      prisma.studentPackage.groupBy({
        by: ["studentId"],
        where: { status: "ACTIVE", validUntil: { gte: now, lt: new Date(now.getTime() + opts.expiryWarningDays * DAY) } },
      }),
    ]);
  const holders = new Set(activeHolders.map((r) => r.studentId));
  const exhausted = exhaustedRows.filter((r) => !holders.has(r.studentId)).length;
  return {
    registered: compare(registered, registeredPrev),
    newStudents: compare(newNow, newPrev),
    active: compare(activeNow.size, activePrev.size),
    paying: compare(payingNow.size, payingPrev.size),
    pendingPayments: pending.length,
    exhaustedCredits: exhausted,
    approachingExpiry: expiring.length,
    inactive: Math.max(0, registered - active30.size),
    activeRatePct: percentOf(activeNow.size, registered),
  };
}

type Bucket = { label: string; value: number };
const toBuckets = (map: Map<string, number>, limit = 12): Bucket[] =>
  [...map.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);

function bump(map: Map<string, number>, key: string | null | undefined, by = 1) {
  const k = key?.trim() || "Not recorded";
  map.set(k, (map.get(k) ?? 0) + by);
}

export type StudentFilters = { grade?: string; subjectId?: string; mentorId?: string; packageName?: string };

/** Full student analytics for the Students tab. */
export async function studentAnalytics(range: DateRange, previous: DateRange, filters: StudentFilters, opts: { expiryWarningDays: number; lowCreditThreshold: number }) {
  const where: Prisma.StudentProfileWhereInput = {
    createdAt: { lt: range.to },
    ...(filters.grade ? { grade: filters.grade } : {}),
    ...(filters.subjectId ? { requirements: { some: { subjectId: filters.subjectId } } } : {}),
    ...(filters.mentorId ? { requirements: { some: { assignedMentorId: filters.mentorId } } } : {}),
    ...(filters.packageName ? { packages: { some: { name: filters.packageName, status: { in: ["ACTIVE", "EXHAUSTED", "EXPIRED"] } } } } : {}),
  };
  const students = await prisma.studentProfile.findMany({
    where,
    select: {
      id: true,
      grade: true,
      board: true,
      city: true,
      curriculum: true,
      createdAt: true,
      user: { select: { status: true } },
      requirements: { select: { subject: { select: { name: true } }, assignedMentor: { select: { user: { select: { name: true } } } } } },
      packages: { where: { status: "ACTIVE" }, select: { name: true } },
      convertedFromLead: { select: { source: true, attribution: { select: { campaign: { select: { channel: true } } } } } },
    },
  });
  const ids = students.map((s) => s.id);
  const idSet = new Set(ids);

  const [kpis, activeNow, payingAll, lastClass, lowCredit] = await Promise.all([
    studentKpis(range, previous, opts),
    distinctStudents({ ...completedIn(range.from, range.to), studentId: { in: ids } }),
    prisma.payment.findMany({
      where: { status: { in: [...CAPTURED_STATUSES] }, studentPackageId: { not: null }, studentPackage: { studentId: { in: ids } } },
      select: { studentPackageId: true, studentPackage: { select: { studentId: true } } },
    }),
    prisma.booking.groupBy({ by: ["studentId"], where: { status: "COMPLETED", studentId: { in: ids } }, _max: { scheduledAt: true } }),
    lowCreditStudents(ids, opts.lowCreditThreshold),
  ]);

  const byGrade = new Map<string, number>();
  const byBoard = new Map<string, number>();
  const byCity = new Map<string, number>();
  const bySubject = new Map<string, number>();
  const byPackage = new Map<string, number>();
  const byTeacher = new Map<string, number>();
  const bySource = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (const s of students) {
    bump(byGrade, s.grade ? `Class ${s.grade.replace(/^class\s*/i, "")}` : null);
    bump(byBoard, s.board ?? s.curriculum);
    bump(byCity, s.city);
    for (const r of s.requirements) bump(bySubject, r.subject.name);
    for (const r of s.requirements) if (r.assignedMentor) bump(byTeacher, r.assignedMentor.user.name);
    if (s.packages.length) for (const p of s.packages) bump(byPackage, p.name);
    else bump(byPackage, "No active package");
    const lead = s.convertedFromLead;
    bump(bySource, lead?.attribution?.campaign?.channel ? lead.attribution.campaign.channel.replace(/_/g, " ").toLowerCase() : lead?.source?.split(":")[0] ?? (lead ? null : "Direct / onboarded"));
    const month = s.createdAt.toISOString().slice(0, 7);
    if (s.createdAt >= new Date(range.to.getTime() - 366 * DAY)) bump(byMonth, month);
  }

  const lotsByStudent = new Map<string, Set<string>>();
  for (const p of payingAll) {
    const sid = p.studentPackage!.studentId;
    if (!idSet.has(sid)) continue;
    const set = lotsByStudent.get(sid) ?? new Set();
    set.add(p.studentPackageId!);
    lotsByStudent.set(sid, set);
  }
  const everPaid = lotsByStudent.size;
  const renewed = [...lotsByStudent.values()].filter((s) => s.size >= 2).length;
  const now = Date.now();
  const lastSeen = new Map(lastClass.map((r) => [r.studentId, r._max.scheduledAt]));
  const payingNotAttending = [...lotsByStudent.keys()].filter((sid) => {
    const last = lastSeen.get(sid);
    return !last || now - last.getTime() > 14 * DAY;
  }).length;

  // Churn: active last period, not active this period.
  const activePrev = await distinctStudents({ ...completedIn(previous.from, previous.to), studentId: { in: ids } });
  const churned = [...activePrev].filter((id) => !activeNow.has(id)).length;
  // New-student retention: first paid in the previous period → attended this period.
  const firstPaid = await prisma.payment.groupBy({
    by: ["studentPackageId"],
    where: { status: { in: [...CAPTURED_STATUSES] }, studentPackage: { studentId: { in: ids } } },
    _min: { verifiedAt: true },
  });
  const pkgStudent = new Map(payingAll.map((p) => [p.studentPackageId!, p.studentPackage!.studentId]));
  const firstPaidByStudent = new Map<string, number>();
  for (const row of firstPaid) {
    const sid = row.studentPackageId ? pkgStudent.get(row.studentPackageId) : undefined;
    const t = row._min.verifiedAt?.getTime();
    if (!sid || !t) continue;
    firstPaidByStudent.set(sid, Math.min(firstPaidByStudent.get(sid) ?? Infinity, t));
  }
  const cohort = [...firstPaidByStudent.entries()].filter(([, t]) => t >= previous.from.getTime() && t < previous.to.getTime()).map(([sid]) => sid);
  const retained = cohort.filter((sid) => activeNow.has(sid)).length;

  return {
    kpis,
    filteredCount: students.length,
    breakdowns: {
      grade: toBuckets(byGrade),
      board: toBuckets(byBoard),
      subject: toBuckets(bySubject),
      city: toBuckets(byCity),
      package: toBuckets(byPackage),
      teacher: toBuckets(byTeacher),
      source: toBuckets(bySource),
      registrations: [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([label, value]) => ({ label, value })),
      activeVsInactive: [
        { label: "Active in period", value: activeNow.size },
        { label: "Not active in period", value: Math.max(0, students.length - activeNow.size) },
      ],
      payingVsNot: [
        { label: "Ever paid", value: everPaid },
        { label: "Never paid", value: Math.max(0, students.length - everPaid) },
      ],
    },
    retention: {
      monthlyActiveRatePct: percentOf(activeNow.size, students.length),
      renewalRatePct: percentOf(renewed, everPaid),
      renewed,
      everPaid,
      churnPct: percentOf(churned, activePrev.size),
      churned,
      newStudentRetentionPct: percentOf(retained, cohort.length),
      newStudentCohort: cohort.length,
      lowCredit: lowCredit,
      payingNotAttending14d: payingNotAttending,
    },
  };
}

/** Students whose ACTIVE packages have ≤ threshold classes left (purchased − consumed − booked). */
async function lowCreditStudents(studentIds: string[], threshold: number): Promise<number> {
  const lots = await prisma.studentPackage.findMany({
    where: { status: "ACTIVE", studentId: { in: studentIds } },
    select: { id: true, studentId: true, classesPurchased: true },
  });
  if (!lots.length) return 0;
  const used = await prisma.booking.groupBy({
    by: ["studentPackageId"],
    where: { studentPackageId: { in: lots.map((l) => l.id) }, status: { in: ["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW"] } },
    _count: { _all: true },
  });
  const usedBy = new Map(used.map((u) => [u.studentPackageId, u._count._all]));
  const remaining = new Map<string, number>();
  for (const lot of lots) remaining.set(lot.studentId, (remaining.get(lot.studentId) ?? 0) + lot.classesPurchased - (usedBy.get(lot.id) ?? 0));
  return [...remaining.values()].filter((left) => left <= threshold).length;
}

const STAGE_ORDER = [
  "NEW_INQUIRY",
  "ASSIGNED",
  "CONTACTED",
  "COUNSELLING",
  "REQUIREMENTS_COLLECTED",
  "EBOOK_DOWNLOADED",
  "DEMO_REQUESTED",
  "DEMO_PAYMENT_PENDING",
  "DEMO_PAID",
  "DEMO_BOOKED",
  "DEMO_COMPLETED",
  "PACKAGE_SELECTED",
  "PAYMENT_PENDING",
  "CONVERTED",
];

/**
 * Enrollment funnel on a lead COHORT: every step counts only leads created
 * in the range, followed to today — so a step's rate never mixes one
 * period's leads with another period's conversions.
 */
export async function enrollmentFunnel(range: DateRange) {
  const leads = await prisma.counsellingRequest.findMany({
    where: { createdAt: { gte: range.from, lt: range.to }, leadType: { not: "TEACHER" }, transferredAt: null },
    select: {
      id: true,
      stage: true,
      convertedStudentId: true,
      stageEvents: { select: { toStage: true } },
      demos: { select: { status: true } },
    },
  });
  const counselled = (l: (typeof leads)[number]) =>
    [l.stage, ...l.stageEvents.map((e) => e.toStage)].some((s) => STAGE_ORDER.indexOf(s) >= STAGE_ORDER.indexOf("COUNSELLING"));
  const studentIds = leads.map((l) => l.convertedStudentId).filter((v): v is string => Boolean(v));
  const [paidLots, activeLearners, visitors] = await Promise.all([
    prisma.payment.findMany({
      where: { status: { in: [...CAPTURED_STATUSES] }, studentPackage: { studentId: { in: studentIds } } },
      select: { studentPackageId: true, studentPackage: { select: { studentId: true } } },
    }),
    distinctStudents({ status: "COMPLETED", studentId: { in: studentIds } }),
    prisma.visitorSession.count({ where: { startedAt: { gte: range.from, lt: range.to } } }).catch(() => null),
  ]);
  const lots = new Map<string, Set<string>>();
  for (const p of paidLots) {
    const sid = p.studentPackage!.studentId;
    const set = lots.get(sid) ?? new Set();
    set.add(p.studentPackageId!);
    lots.set(sid, set);
  }
  const demoBooked = leads.filter((l) => l.demos.length > 0);
  const demoDone = leads.filter((l) => l.demos.some((d) => d.status === "COMPLETED"));
  const enrolled = leads.filter((l) => l.convertedStudentId);
  const paid = enrolled.filter((l) => lots.has(l.convertedStudentId!));
  const paidAfterDemo = demoDone.filter((l) => l.convertedStudentId && lots.has(l.convertedStudentId));
  const steps = [
    { key: "visitors", label: "Website visits", value: visitors, note: visitors === null ? "Visitor analytics not available" : "Sessions in the range (not a lead cohort)" },
    { key: "leads", label: "Leads generated", value: leads.length },
    { key: "counselled", label: "Counselling done", value: leads.filter(counselled).length },
    { key: "demoBooked", label: "Demo booked", value: demoBooked.length },
    { key: "demoCompleted", label: "Demo completed", value: demoDone.length },
    { key: "enrolled", label: "Enrolled", value: enrolled.length },
    { key: "firstPayment", label: "First payment", value: paid.length },
    { key: "active", label: "Active learning", value: enrolled.filter((l) => activeLearners.has(l.convertedStudentId!)).length },
    { key: "renewed", label: "Package renewed", value: enrolled.filter((l) => (lots.get(l.convertedStudentId!)?.size ?? 0) >= 2).length },
  ];
  const withRates = steps.map((step, i) => {
    const prev = i > 1 ? steps[i - 1].value : null;
    return {
      ...step,
      fromPreviousPct: prev !== null && step.value !== null ? percentOf(step.value, prev) : null,
      fromLeadsPct: i >= 1 && step.value !== null ? percentOf(step.value, leads.length) : null,
    };
  });
  return {
    cohort: { from: range.fromKey, to: range.toKey, definition: "Leads created in the range, each followed to today." },
    steps: withRates,
    demoToPaidPct: percentOf(paidAfterDemo.length, demoDone.length),
    leadToPaidPct: percentOf(paid.length, leads.length),
  };
}
