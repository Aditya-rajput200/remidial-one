import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { User } from "@/lib/generated/prisma/client";
import { userHasPermission } from "@/lib/auth/rbac";
import { BillingNotFoundError } from "@/lib/billing/errors";
import { loadWalletSummary } from "@/lib/billing/ledger";
import { classNumberFromGrade, listSelfServePlans } from "@/lib/billing/pricing";
import { quotePrice } from "@/lib/billing/money";
import { effectiveCycleDiscountBps, type BillingCycle } from "@/lib/billing/policy";
import { getBillingPolicy, getBillingProfile } from "@/lib/billing/settings";
import { isRazorpayConfigured, isRazorpayTestMode } from "@/lib/payments/razorpay";

/**
 * Who may read a student's fees: the student, an APPROVED parent (re-derived
 * from ParentChildLink on every call), or staff with payments.read. Anyone
 * else gets the same 404 as a student that doesn't exist.
 */
export async function assertCanViewStudentBilling(user: Pick<User, "id" | "role">, studentId: string): Promise<"parent" | "student" | "staff"> {
  const s = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    select: { userId: true, parentLinks: { where: { status: "APPROVED" }, select: { parent: { select: { userId: true } } } } },
  });
  if (!s) throw new BillingNotFoundError("Student not found");
  if (s.userId === user.id) return "student";
  if (s.parentLinks.some((l) => l.parent.userId === user.id)) return "parent";
  if (await userHasPermission(user, "payments.read")) return "staff";
  throw new BillingNotFoundError("Student not found");
}

export async function billingOverview(studentId: string, viewer: "parent" | "student" | "staff") {
  const [student, wallet, lots, payments, policy, profile] = await Promise.all([
    prisma.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: {
        id: true,
        studentCode: true,
        grade: true,
        user: { select: { name: true } },
        requirements: { where: { status: "ACTIVE" }, select: { subject: { select: { name: true } }, assignedMentor: { select: { user: { select: { name: true } } } } } },
      },
    }),
    loadWalletSummary(studentId),
    prisma.studentPackage.findMany({
      where: { studentId, status: { not: "DRAFT" } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        name: true,
        status: true,
        billingCycle: true,
        classesPurchased: true,
        priceMinor: true,
        basePriceMinor: true,
        cycleDiscountMinor: true,
        promoDiscountMinor: true,
        taxMinor: true,
        currency: true,
        validFrom: true,
        validUntil: true,
        paymentDueDate: true,
        activatedAt: true,
        createdAt: true,
        packageId: true,
        renewedBy: { select: { id: true, status: true } },
        payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, providerLinkUrl: true, checkout: true } },
        bookings: { select: { status: true } },
      },
    }),
    prisma.payment.findMany({
      where: { studentPackage: { studentId } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        status: true,
        amountMinor: true,
        refundedMinor: true,
        currency: true,
        method: true,
        checkout: true,
        verifiedAt: true,
        createdAt: true,
        providerPaymentId: true,
        studentPackage: { select: { name: true, billingCycle: true } },
        invoice: { select: { id: true, number: true } },
      },
    }),
    getBillingPolicy(),
    getBillingProfile(),
  ]);

  const ledgerBalance = new Map(wallet.lots.map((l) => [l.id, l.balance]));
  const packages = lots.map((l) => {
    const completed = l.bookings.filter((b) => b.status === "COMPLETED").length;
    const noShow = l.bookings.filter((b) => b.status === "NO_SHOW").length;
    const scheduled = l.bookings.filter((b) => b.status === "PENDING" || b.status === "CONFIRMED").length;
    const remaining = ledgerBalance.has(l.id) ? ledgerBalance.get(l.id)! : Math.max(0, l.classesPurchased - completed - noShow);
    return {
      id: l.id,
      name: l.name,
      planId: l.packageId,
      status: l.status,
      billingCycle: l.billingCycle,
      classesPurchased: l.classesPurchased,
      classesUsed: completed + (policy.noShowPolicy === "DEDUCT" ? noShow : 0),
      classesScheduled: scheduled,
      classesRemaining: remaining,
      originalMinor: l.basePriceMinor ?? l.priceMinor,
      discountMinor: l.cycleDiscountMinor + l.promoDiscountMinor,
      finalMinor: l.priceMinor,
      taxMinor: l.taxMinor,
      currency: l.currency,
      purchasedAt: (l.activatedAt ?? l.createdAt).toISOString(),
      validFrom: l.validFrom?.toISOString() ?? null,
      validUntil: l.validUntil?.toISOString() ?? null,
      paymentDueDate: l.paymentDueDate?.toISOString() ?? null,
      canRenew: Boolean(l.activatedAt && l.packageId && (!l.renewedBy || l.renewedBy.status === "AWAITING_PAYMENT" || l.renewedBy.status === "CANCELLED")),
      renewalPaid: Boolean(l.renewedBy && ["ACTIVE", "EXHAUSTED"].includes(l.renewedBy.status)),
      payLinkUrl: l.status === "AWAITING_PAYMENT" && l.payments[0]?.providerLinkUrl && ["CREATED", "PENDING"].includes(l.payments[0].status) ? l.payments[0].providerLinkUrl : null,
    };
  });

  const current = packages.find((p) => p.status === "ACTIVE") ?? packages.find((p) => p.status === "EXHAUSTED") ?? null;
  const outstanding = packages.filter((p) => p.status === "AWAITING_PAYMENT" && p.payLinkUrl);
  const periodic = packages.find((p) => (p.billingCycle === "WEEKLY" || p.billingCycle === "MONTHLY") && ["ACTIVE", "EXHAUSTED"].includes(p.status) && !p.renewalPaid);
  const nextDue = outstanding[0]?.paymentDueDate
    ? { date: outstanding[0].paymentDueDate, amountMinor: outstanding[0].finalMinor, label: outstanding[0].name, kind: "REQUESTED" as const }
    : periodic?.validUntil
      ? { date: periodic.validUntil, amountMinor: periodic.finalMinor, label: periodic.name, kind: "RENEWAL" as const }
      : null;

  const reminders = viewer === "staff" || viewer === "parent"
    ? await prisma.feeReminder.findMany({ where: { studentId, status: "SENT" }, orderBy: { sentAt: "desc" }, take: 5, select: { kind: true, channel: true, sentAt: true, subject: true } })
    : [];

  // Plans the parent can buy for this child, priced by the server.
  const classNumber = classNumberFromGrade(student.grade);
  const plans = viewer === "student" ? [] : (await listSelfServePlans(classNumber)).map((p) => {
    const q = quotePrice(p.priceMinor, { cycleDiscountBps: effectiveCycleDiscountBps(p, policy), taxRateBps: profile.taxRateBps, pricesIncludeTax: profile.pricesIncludeTax });
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      billingCycle: p.billingCycle as BillingCycle,
      classCount: p.classCount!,
      validityDays: p.validityDays,
      classDurationMinutes: p.classDurationMinutes,
      subjects: p.subjects.map((s) => s.name),
      originalMinor: q.basePriceMinor,
      discountMinor: q.discountMinor,
      finalMinor: q.finalMinor,
      perClassMinor: Math.round(q.finalMinor / p.classCount!),
      currency: p.currency,
    };
  });

  return {
    student: {
      id: student.id,
      code: student.studentCode,
      name: student.user.name,
      grade: student.grade,
      teachers: student.requirements.filter((r) => r.assignedMentor).map((r) => ({ subject: r.subject.name, teacher: r.assignedMentor!.user.name })),
    },
    wallet: { available: wallet.available, purchased: wallet.creditsPurchased, consumed: wallet.creditsConsumed, expired: wallet.creditsExpired, reserved: wallet.reserved, ledgerTracked: wallet.lots.length > 0 && wallet.creditsPurchased > 0 },
    current,
    packages,
    outstandingMinor: outstanding.reduce((s, p) => s + p.finalMinor, 0),
    nextDue,
    payments: payments.map((p) => ({
      id: p.id,
      status: p.status,
      amountMinor: p.amountMinor,
      refundedMinor: p.refundedMinor ?? 0,
      currency: p.currency,
      method: p.method,
      packageName: p.studentPackage?.name ?? "—",
      billingCycle: p.studentPackage?.billingCycle ?? null,
      paidAt: p.verifiedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      reference: p.providerPaymentId,
      invoice: p.invoice,
    })),
    reminders: reminders.map((r) => ({ kind: r.kind, channel: r.channel, sentAt: r.sentAt?.toISOString() ?? null, subject: r.subject })),
    plans,
    gateway: { configured: isRazorpayConfigured(), testMode: isRazorpayTestMode() },
    canPay: viewer === "parent",
  };
}

export async function walletTransactions(studentId: string, take = 100) {
  const rows = await prisma.walletTransaction.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, type: true, credits: true, balanceAfter: true, lotBalanceAfter: true, reason: true, referenceType: true, referenceId: true, createdAt: true, studentPackage: { select: { name: true } } },
  });
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), packageName: r.studentPackage?.name ?? null }));
}

/**
 * Payment detail with its event history, for the parent/admin drawer.
 * Ownership is checked by the caller via assertCanViewStudentBilling.
 */
export async function paymentDetail(paymentId: string) {
  const p = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      status: true,
      amountMinor: true,
      refundedMinor: true,
      currency: true,
      method: true,
      checkout: true,
      providerOrderId: true,
      providerPaymentId: true,
      failureReason: true,
      createdAt: true,
      verifiedAt: true,
      studentPackage: { select: { id: true, name: true, studentId: true, billingCycle: true, basePriceMinor: true, cycleDiscountMinor: true, promoDiscountMinor: true, promoCode: true, taxMinor: true, classesPurchased: true } },
      demoBookingId: true,
      invoice: { select: { id: true, number: true } },
      events: { orderBy: { createdAt: "asc" }, select: { fromStatus: true, toStatus: true, source: true, note: true, createdAt: true } },
      refunds: { orderBy: { createdAt: "desc" }, select: { id: true, amountMinor: true, status: true, reason: true, creditsReversed: true, initiatedInApp: true, createdAt: true, processedAt: true } },
      payer: { select: { name: true, email: true } },
    },
  });
  if (!p) throw new BillingNotFoundError("Payment not found");
  return p;
}

// ---------------------------------------------------------------------------
// Teacher
// ---------------------------------------------------------------------------

export async function teacherEarningsView(mentorId: string) {
  const [agg, recent, classes, currentShare] = await Promise.all([
    prisma.teacherEarning.aggregate({ where: { mentorId }, _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true } }),
    prisma.teacherEarning.findMany({
      where: { mentorId },
      orderBy: { earnedAt: "desc" },
      take: 100,
      select: { id: true, kind: true, bookingId: true, revenueMinor: true, teacherShareBps: true, teacherAmountMinor: true, payoutId: true, earnedAt: true, note: true },
    }),
    prisma.booking.aggregate({ where: { mentorId, status: "COMPLETED" }, _count: { _all: true }, _sum: { durationMinutes: true } }),
    prisma.revenueShareConfig.findMany({ where: { effectiveFrom: { lte: new Date() }, OR: [{ mentorId }, { mentorId: null }] }, orderBy: { effectiveFrom: "desc" }, select: { mentorId: true, teacherShareBps: true } }),
  ]);
  const bookingIds = recent.map((r) => r.bookingId).filter((x): x is string => Boolean(x));
  const bookings = await prisma.booking.findMany({ where: { id: { in: bookingIds } }, select: { id: true, scheduledAt: true, durationMinutes: true, subject: { select: { name: true } }, student: { select: { user: { select: { name: true } } } } } });
  const byId = new Map(bookings.map((b) => [b.id, b]));

  // Payouts belong to the business-finance module (TeacherPayout). Read them
  // defensively: that table may not be migrated yet.
  let payouts: { id: string; payoutNumber: number; status: string; amountMinor: number; periodMonth: string; paidAt: Date | null; reference: string | null }[] = [];
  try {
    payouts = await prisma.$queryRaw`SELECT id, "payoutNumber", status::text AS status, "amountMinor", "periodMonth", "paidAt", reference FROM "TeacherPayout" WHERE "mentorId" = ${mentorId} ORDER BY "createdAt" DESC LIMIT 24`;
  } catch {
    payouts = [];
  }
  const paidPayoutIds = new Set(payouts.filter((p) => p.status === "PAID").map((p) => p.id));
  const earned = agg._sum.teacherAmountMinor ?? 0;
  const paid = recent.filter((r) => r.payoutId && paidPayoutIds.has(r.payoutId)).reduce((s, r) => s + r.teacherAmountMinor, 0);
  const paidAll = payouts.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amountMinor, 0);
  const own = currentShare.find((c) => c.mentorId === mentorId) ?? currentShare.find((c) => c.mentorId === null);

  return {
    summary: {
      completedClasses: classes._count._all,
      teachingHours: Math.round(((classes._sum.durationMinutes ?? 0) / 60) * 10) / 10,
      attributableRevenueMinor: agg._sum.revenueMinor ?? 0,
      teacherShareBps: own?.teacherShareBps ?? 7000,
      earnedMinor: earned,
      paidMinor: Math.max(paid, paidAll),
      pendingMinor: earned - Math.max(paid, paidAll),
    },
    earnings: recent.map((r) => {
      const b = r.bookingId ? byId.get(r.bookingId) : undefined;
      return {
        id: r.id,
        kind: r.kind,
        earnedAt: r.earnedAt.toISOString(),
        revenueMinor: r.revenueMinor,
        teacherShareBps: r.teacherShareBps,
        teacherAmountMinor: r.teacherAmountMinor,
        settled: Boolean(r.payoutId && paidPayoutIds.has(r.payoutId)),
        note: r.note,
        subject: b?.subject.name ?? null,
        student: b?.student.user.name ?? null,
        classAt: b?.scheduledAt.toISOString() ?? null,
        minutes: b?.durationMinutes ?? null,
      };
    }),
    payouts: payouts.map((p) => ({ ...p, paidAt: p.paidAt ? new Date(p.paidAt).toISOString() : null })),
  };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

const IST = 5.5 * 3_600_000;
function istStartOfDay(d: Date) {
  const t = new Date(d.getTime() + IST);
  t.setUTCHours(0, 0, 0, 0);
  return new Date(t.getTime() - IST);
}
function istStartOfMonth(d: Date) {
  const t = new Date(d.getTime() + IST);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) - IST);
}

export async function adminBillingOverview() {
  const now = new Date();
  const today = istStartOfDay(now);
  const month = istStartOfMonth(now);
  const sumPaid = (where: Prisma.PaymentWhereInput) => prisma.payment.aggregate({ where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] }, ...where }, _sum: { amountMinor: true }, _count: { _all: true } });
  const [all, todayAgg, monthAgg, statusGroups, refunds, outstanding, activeSubs, expiring, earnings, issues] = await Promise.all([
    sumPaid({}),
    sumPaid({ verifiedAt: { gte: today } }),
    sumPaid({ verifiedAt: { gte: month } }),
    prisma.payment.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.paymentRefund.aggregate({ where: { status: "PROCESSED" }, _sum: { amountMinor: true } }),
    prisma.studentPackage.aggregate({ where: { status: "AWAITING_PAYMENT", payments: { some: { providerLinkUrl: { not: null }, status: { in: ["CREATED", "PENDING"] } } } }, _sum: { priceMinor: true }, _count: { _all: true } }),
    prisma.studentPackage.count({ where: { status: "ACTIVE", billingCycle: { in: ["WEEKLY", "MONTHLY"] } } }),
    prisma.studentPackage.count({ where: { status: "ACTIVE", validUntil: { gte: now, lte: new Date(now.getTime() + 7 * 86_400_000) } } }),
    prisma.teacherEarning.aggregate({ _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true } }),
    prisma.reconciliationIssue.groupBy({ by: ["severity"], where: { status: "OPEN" }, _count: { _all: true } }),
  ]);
  const count = (s: string) => statusGroups.find((g) => g.status === s)?._count._all ?? 0;
  const collected = all._sum.amountMinor ?? 0;
  const refunded = refunds._sum.amountMinor ?? 0;
  const recognised = earnings._sum.revenueMinor ?? 0;
  return {
    totalCollectionsMinor: collected,
    todayCollectionsMinor: todayAgg._sum.amountMinor ?? 0,
    monthCollectionsMinor: monthAgg._sum.amountMinor ?? 0,
    successfulPayments: count("PAID") + count("PARTIALLY_REFUNDED") + count("REFUNDED"),
    pendingPayments: count("CREATED") + count("PENDING") + count("AUTHORIZED"),
    failedPayments: count("FAILED") + count("EXPIRED") + count("CANCELLED"),
    refundsMinor: refunded,
    outstandingMinor: outstanding._sum.priceMinor ?? 0,
    outstandingCount: outstanding._count._all,
    activeSubscriptions: activeSubs,
    expiringPackages: expiring,
    recognisedRevenueMinor: recognised,
    teacherEarnedMinor: earnings._sum.teacherAmountMinor ?? 0,
    platformCommissionMinor: earnings._sum.platformAmountMinor ?? 0,
    /** Collected, not yet delivered: a liability, never teacher income. */
    deferredRevenueMinor: Math.max(0, collected - refunded - recognised),
    openIssues: Object.fromEntries(issues.map((i) => [i.severity, i._count._all])),
  };
}

export type PaymentFilter = {
  q?: string;
  status?: string;
  cycle?: string;
  from?: Date;
  to?: Date;
  sort?: "date" | "amount";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
};

export async function adminPayments(f: PaymentFilter) {
  const where: Prisma.PaymentWhereInput = {
    studentPackageId: { not: null },
    ...(f.status ? { status: f.status as never } : {}),
    ...(f.cycle ? { studentPackage: { billingCycle: f.cycle as never } } : {}),
    ...(f.from || f.to ? { createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
    ...(f.q
      ? {
          OR: [
            { id: { contains: f.q } },
            { providerPaymentId: { contains: f.q } },
            { providerOrderId: { contains: f.q } },
            { studentPackage: { student: { studentCode: { equals: f.q.toUpperCase() } } } },
            { studentPackage: { student: { user: { name: { contains: f.q, mode: "insensitive" } } } } },
            { payer: { name: { contains: f.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const pageSize = Math.min(500, Math.max(1, f.pageSize ?? 25));
  const page = Math.max(1, f.page ?? 1);
  const [total, rows] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      orderBy: f.sort === "amount" ? { amountMinor: f.dir ?? "desc" } : { createdAt: f.dir ?? "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        status: true,
        amountMinor: true,
        refundedMinor: true,
        currency: true,
        method: true,
        checkout: true,
        createdAt: true,
        verifiedAt: true,
        providerPaymentId: true,
        payer: { select: { name: true } },
        invoice: { select: { id: true, number: true } },
        studentPackage: {
          select: {
            name: true,
            billingCycle: true,
            basePriceMinor: true,
            cycleDiscountMinor: true,
            promoDiscountMinor: true,
            priceMinor: true,
            student: { select: { id: true, studentCode: true, user: { select: { name: true } } } },
          },
        },
      },
    }),
  ]);
  return {
    total,
    page,
    pageSize,
    rows: rows.map((r) => ({
      id: r.id,
      status: r.status,
      studentId: r.studentPackage!.student.id,
      studentCode: r.studentPackage!.student.studentCode,
      studentName: r.studentPackage!.student.user.name,
      parentName: r.payer?.name ?? null,
      packageName: r.studentPackage!.name,
      billingCycle: r.studentPackage!.billingCycle,
      originalMinor: r.studentPackage!.basePriceMinor ?? r.amountMinor,
      discountMinor: r.studentPackage!.cycleDiscountMinor + r.studentPackage!.promoDiscountMinor,
      finalMinor: r.amountMinor,
      refundedMinor: r.refundedMinor ?? 0,
      method: r.method,
      checkout: r.checkout,
      createdAt: r.createdAt.toISOString(),
      paidAt: r.verifiedAt?.toISOString() ?? null,
      reference: r.providerPaymentId,
      invoice: r.invoice,
    })),
  };
}

/** Per-teacher earnings summary for finance (payout settlement is the finance module's). */
export async function adminEarningsByTeacher(from?: Date, to?: Date) {
  const rows = await prisma.teacherEarning.groupBy({
    by: ["mentorId"],
    where: from || to ? { earnedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {},
    _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true },
    _count: { _all: true },
  });
  const mentors = await prisma.mentorProfile.findMany({ where: { id: { in: rows.map((r) => r.mentorId) } }, select: { id: true, teacherCode: true, user: { select: { name: true } } } });
  const m = new Map(mentors.map((x) => [x.id, x]));
  return rows
    .map((r) => ({
      mentorId: r.mentorId,
      teacherCode: m.get(r.mentorId)?.teacherCode ?? null,
      name: m.get(r.mentorId)?.user.name ?? "—",
      entries: r._count._all,
      revenueMinor: r._sum.revenueMinor ?? 0,
      teacherMinor: r._sum.teacherAmountMinor ?? 0,
      platformMinor: r._sum.platformAmountMinor ?? 0,
    }))
    .sort((a, b) => b.teacherMinor - a.teacherMinor);
}
