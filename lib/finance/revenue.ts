import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { balancesAt } from "@/lib/finance/aggregate";
import { loadFacts, CAPTURED_STATUSES } from "@/lib/finance/engine";
import { periodTotals } from "@/lib/finance/overview";
import { dayKeyOf, dayKeysInRange, type DateRange } from "@/lib/finance/periods";

const CYCLE_LABEL: Record<string, string> = {
  SINGLE_CLASS: "Single class",
  WEEKLY: "Weekly plan",
  MONTHLY: "Monthly plan",
  PREPAID: "Prepaid package",
};
const KIND_LABEL: Record<string, string> = { FIXED_CLASSES: "Prepaid package", MONTHLY: "Monthly plan", CUSTOM: "Custom package" };

export function productLabel(billingCycle: string | null | undefined, kind: string | null | undefined): string {
  if (billingCycle) return CYCLE_LABEL[billingCycle] ?? billingCycle;
  return kind ? (KIND_LABEL[kind] ?? kind) : "Other";
}

type Row = { label: string; recognisedMinor: number; teacherMinor: number; platformMinor: number; classes: number };

function add(map: Map<string, Row>, label: string, e: { revenueMinor: number; teacherMinor: number; platformMinor: number }, classes: number) {
  const row = map.get(label) ?? { label, recognisedMinor: 0, teacherMinor: 0, platformMinor: 0, classes: 0 };
  row.recognisedMinor += e.revenueMinor;
  row.teacherMinor += e.teacherMinor;
  row.platformMinor += e.platformMinor;
  row.classes += classes;
  map.set(label, row);
}

const sorted = (map: Map<string, Row>) => [...map.values()].sort((a, b) => b.recognisedMinor - a.recognisedMinor);

export async function buildRevenue(range: DateRange, previous: DateRange) {
  const policy = await getFinancePolicy();
  const now = new Date();
  const until = range.to.getTime() > now.getTime() ? now : range.to;
  const facts = await loadFacts(until, policy);
  const cur = periodTotals(facts, range, policy);
  const prev = periodTotals(facts, previous, policy);
  const bal = balancesAt(facts, until);

  const inRange = (d: Date) => d.getTime() >= range.from.getTime() && d.getTime() < range.to.getTime();
  const earnings = facts.earnings.filter((e) => inRange(e.at));
  const bookingIds = [...new Set(earnings.map((e) => e.bookingId).filter((v): v is string => Boolean(v)))];
  const lotIds = [...new Set(earnings.map((e) => e.studentPackageId).filter((v): v is string => Boolean(v)))];
  const mentorIds = [...new Set(earnings.map((e) => e.mentorId))];

  const [bookings, lots, mentors, outstanding, failed, pendingVerification] = await Promise.all([
    prisma.booking.findMany({
      where: { id: { in: bookingIds } },
      select: { id: true, gradeLabel: true, subject: { select: { name: true } }, student: { select: { grade: true } } },
    }),
    prisma.studentPackage.findMany({ where: { id: { in: lotIds } }, select: { id: true, billingCycle: true, kind: true } }),
    prisma.mentorProfile.findMany({ where: { id: { in: mentorIds } }, select: { id: true, teacherCode: true, user: { select: { name: true } } } }),
    prisma.studentPackage.aggregate({ where: { status: "AWAITING_PAYMENT" }, _sum: { priceMinor: true }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: { status: "FAILED", createdAt: { gte: range.from, lt: range.to } }, _sum: { amountMinor: true }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: { status: { in: ["PENDING", "AUTHORIZED"] } }, _sum: { amountMinor: true }, _count: { _all: true } }),
  ]);
  const bookingById = new Map(bookings.map((b) => [b.id, b]));
  const lotById = new Map(lots.map((l) => [l.id, l]));
  const mentorName = new Map(mentors.map((m) => [m.id, `${m.user.name}${m.teacherCode ? ` (${m.teacherCode})` : ""}`]));

  const byProduct = new Map<string, Row>();
  const byGrade = new Map<string, Row>();
  const bySubject = new Map<string, Row>();
  const byTeacher = new Map<string, Row>();
  for (const e of earnings) {
    const classes = e.kind === "CLASS_EARNING" ? 1 : e.kind === "REVERSAL" ? -1 : 0;
    const lot = e.studentPackageId ? lotById.get(e.studentPackageId) : undefined;
    const booking = e.bookingId ? bookingById.get(e.bookingId) : undefined;
    add(byProduct, lot ? productLabel(lot.billingCycle, lot.kind) : "Other", e, classes);
    const grade = booking?.gradeLabel ?? booking?.student.grade ?? null;
    add(byGrade, grade ? `Class ${grade.replace(/^class\s*/i, "")}` : "Not recorded", e, classes);
    add(bySubject, booking?.subject.name ?? "Not recorded", e, classes);
    add(byTeacher, mentorName.get(e.mentorId) ?? "Unknown teacher", e, classes);
  }

  // Collections by product, from package sales in the range.
  const collectionsByProduct = new Map<string, number>();
  for (const s of facts.sales.filter((s) => inRange(s.at))) {
    const label = productLabel(s.billingCycle, s.kind);
    collectionsByProduct.set(label, (collectionsByProduct.get(label) ?? 0) + s.finalMinor);
  }

  const daily = new Map(dayKeysInRange(range).map((k) => [k, { day: k, collectedMinor: 0, refundedMinor: 0, recognisedMinor: 0, platformMinor: 0, teacherMinor: 0 }]));
  for (const c of facts.collections) if (inRange(c.at)) daily.get(dayKeyOf(c.at))!.collectedMinor += c.amountMinor;
  for (const r of facts.refunds) if (inRange(r.at)) daily.get(dayKeyOf(r.at))!.refundedMinor += r.amountMinor;
  for (const e of earnings) {
    const d = daily.get(dayKeyOf(e.at))!;
    d.recognisedMinor += e.revenueMinor;
    d.platformMinor += e.platformMinor;
    d.teacherMinor += e.teacherMinor;
  }

  return {
    breakdown: {
      grossFeesMinor: cur.grossFeesMinor,
      discountsMinor: cur.discountsMinor,
      refundsMinor: cur.refundsMinor,
      netCollectionsMinor: cur.netCollectionsMinor,
      taxMinor: cur.taxCollectedMinor,
      gatewayMinor: cur.expenses.GATEWAY,
      recognisedMinor: cur.recognisedRevenueMinor,
      deferredMinor: bal.deferredMinor,
      teacherMinor: cur.teacherShareMinor,
      platformMinor: cur.platformShareMinor,
      demoFeesMinor: cur.demoFeesMinor,
      outstanding: { amountMinor: outstanding._sum.priceMinor ?? 0, count: outstanding._count._all },
      failed: { amountMinor: failed._sum.amountMinor ?? 0, count: failed._count._all },
      pendingVerification: { amountMinor: pendingVerification._sum.amountMinor ?? 0, count: pendingVerification._count._all },
      previous: {
        netCollectionsMinor: prev.netCollectionsMinor,
        recognisedMinor: prev.recognisedRevenueMinor,
        platformMinor: prev.platformShareMinor,
      },
    },
    collectionsByProduct: [...collectionsByProduct.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    byProduct: sorted(byProduct),
    byGrade: sorted(byGrade),
    bySubject: sorted(bySubject),
    byTeacher: sorted(byTeacher).slice(0, 20),
    daily: [...daily.values()],
    taxNote:
      cur.taxCollectedMinor === 0
        ? "No tax is recorded on packages in this range. GST is shown only when tax is configured in billing and charged on the package."
        : null,
  };
}

export type PaymentQuery = {
  page: number;
  pageSize: number;
  status?: string;
  q?: string;
  purpose?: "package" | "demo";
  sort: "date" | "amount";
  dir: "asc" | "desc";
};

/** The payment table: every Payment row (any status) created in the range. */
export async function listPayments(range: DateRange, query: PaymentQuery) {
  const where: Prisma.PaymentWhereInput = {
    createdAt: { gte: range.from, lt: range.to },
    ...(query.status ? { status: query.status as Prisma.EnumPaymentStatusFilter["equals"] } : {}),
    ...(query.purpose === "package" ? { studentPackageId: { not: null } } : query.purpose === "demo" ? { demoBookingId: { not: null } } : {}),
    ...(query.q
      ? {
          OR: [
            { studentPackage: { student: { user: { name: { contains: query.q, mode: "insensitive" } } } } },
            { payer: { name: { contains: query.q, mode: "insensitive" } } },
            { providerPaymentId: { contains: query.q } },
            { demoBooking: { lead: { studentName: { contains: query.q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      orderBy: query.sort === "amount" ? { amountMinor: query.dir } : { createdAt: query.dir },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        amountMinor: true,
        status: true,
        method: true,
        providerPaymentId: true,
        providerOrderId: true,
        createdAt: true,
        capturedAt: true,
        verifiedAt: true,
        refundedMinor: true,
        payer: { select: { name: true } },
        refunds: { where: { status: "PROCESSED" }, select: { amountMinor: true } },
        studentPackage: {
          select: {
            name: true,
            priceMinor: true,
            basePriceMinor: true,
            cycleDiscountMinor: true,
            promoDiscountMinor: true,
            taxMinor: true,
            billingCycle: true,
            kind: true,
            student: { select: { id: true, studentCode: true, user: { select: { name: true } } } },
          },
        },
        demoBooking: { select: { bookingNumber: true, lead: { select: { studentName: true, parentName: true } } } },
      },
    }),
  ]);
  return {
    total,
    page: query.page,
    pageSize: query.pageSize,
    rows: rows.map((p) => {
      const sp = p.studentPackage;
      const discount = sp ? sp.cycleDiscountMinor + sp.promoDiscountMinor : 0;
      const refunded = p.refunds.length ? p.refunds.reduce((s, r) => s + r.amountMinor, 0) : (p.refundedMinor ?? 0);
      const captured = (CAPTURED_STATUSES as readonly string[]).includes(p.status);
      return {
        id: p.id,
        student: sp ? `${sp.student.user.name}${sp.student.studentCode ? ` · ${sp.student.studentCode}` : ""}` : (p.demoBooking?.lead.studentName ?? "—"),
        studentId: sp?.student.id ?? null,
        parent: p.payer?.name ?? p.demoBooking?.lead.parentName ?? null,
        item: sp ? `${sp.name} · ${productLabel(sp.billingCycle, sp.kind)}` : p.demoBooking ? `Demo fee · DB-${String(p.demoBooking.bookingNumber).padStart(5, "0")}` : "—",
        originalFeeMinor: sp ? (sp.basePriceMinor ?? sp.priceMinor - sp.taxMinor + discount) : p.amountMinor,
        discountMinor: discount,
        finalMinor: sp?.priceMinor ?? p.amountMinor,
        collectedMinor: captured ? p.amountMinor : 0,
        method: p.method,
        gatewayRef: p.providerPaymentId ?? p.providerOrderId,
        status: p.status,
        date: (p.capturedAt ?? p.verifiedAt ?? p.createdAt).toISOString(),
        refundedMinor: refunded,
        refundStatus: refunded <= 0 ? "None" : refunded >= p.amountMinor ? "Full" : "Partial",
      };
    }),
  };
}
