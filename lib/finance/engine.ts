import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { ExpenseGroup } from "@/lib/finance/profit";
import { dateColumnToKey } from "@/lib/finance/periods";
import type { Facts } from "@/lib/finance/aggregate";
import { rethrowSetup } from "@/lib/finance/errors";
import type { FinancePolicy } from "@/lib/finance/policy";

/**
 * Loads every source fact up to `until` (exclusive) — cumulative balances
 * (deferred revenue, teacher liability) need history, and period totals are
 * just filters over the same rows (./aggregate.ts).
 *
 * Sources (nothing here is typed in for the dashboard):
 *   Payment (captured: PAID / PARTIALLY_REFUNDED / REFUNDED)  → collections
 *   StudentPackage (activated)                                → gross fee, discounts, tax
 *   PaymentRefund (PROCESSED) or legacy Payment.refundedMinor → refunds
 *   Payment.rawPayload Razorpay `fee`                         → gateway charges
 *   TeacherEarning                                            → recognised revenue + shares
 *   BusinessExpense (POSTED, not planned)                     → expenses
 *   SalaryRecord (not VOID)                                   → salaries
 *   TeacherPayout                                             → payouts
 */
export const CAPTURED_STATUSES = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] as const;

export async function loadFacts(until: Date, policy: Pick<FinancePolicy, "expenseTaxTreatment">): Promise<Facts> {
  try {
    const [payments, sales, refundRows, legacyRefunds, gatewayRows, earnings, expenses, salaries, payouts] = await Promise.all([
      prisma.payment.findMany({
        where: { status: { in: [...CAPTURED_STATUSES] }, OR: [{ capturedAt: { lt: until } }, { capturedAt: null, verifiedAt: { lt: until } }] },
        select: {
          id: true,
          amountMinor: true,
          capturedAt: true,
          verifiedAt: true,
          updatedAt: true,
          studentPackageId: true,
          demoBookingId: true,
          studentPackage: { select: { studentId: true } },
          demoBooking: { select: { lead: { select: { convertedStudentId: true } } } },
        },
      }),
      prisma.studentPackage.findMany({
        where: { activatedAt: { not: null, lt: until } },
        select: {
          id: true,
          studentId: true,
          activatedAt: true,
          priceMinor: true,
          basePriceMinor: true,
          cycleDiscountMinor: true,
          promoDiscountMinor: true,
          taxMinor: true,
          billingCycle: true,
          kind: true,
          name: true,
        },
      }),
      prisma.paymentRefund.findMany({
        where: { status: "PROCESSED", processedAt: { lt: until } },
        select: {
          paymentId: true,
          amountMinor: true,
          processedAt: true,
          payment: { select: { demoBookingId: true, studentPackage: { select: { studentId: true } } } },
        },
      }),
      // Refunds recorded before PaymentRefund existed live only on the Payment row.
      prisma.payment.findMany({
        where: { refundedMinor: { gt: 0 }, refundedAt: { lt: until }, refunds: { none: { status: "PROCESSED" } } },
        select: { id: true, refundedMinor: true, refundedAt: true, demoBookingId: true, studentPackage: { select: { studentId: true } } },
      }),
      prisma.$queryRaw<{ id: string; at: Date; fee: bigint | null }[]>(Prisma.sql`
        SELECT p."id",
               COALESCE(p."capturedAt", p."verifiedAt", p."updatedAt") AS "at",
               CASE
                 WHEN (p."rawPayload" #>> '{payload,payment,entity,fee}') ~ '^[0-9]+$' THEN (p."rawPayload" #>> '{payload,payment,entity,fee}')::bigint
                 WHEN (p."rawPayload" #>> '{fee}') ~ '^[0-9]+$' THEN (p."rawPayload" #>> '{fee}')::bigint
                 ELSE NULL
               END AS "fee"
        FROM "Payment" p
        WHERE p."status"::text IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')
          AND COALESCE(p."capturedAt", p."verifiedAt", p."updatedAt") < ${until}
      `),
      prisma.teacherEarning.findMany({
        where: { earnedAt: { lt: until } },
        select: {
          id: true,
          earnedAt: true,
          mentorId: true,
          bookingId: true,
          studentPackageId: true,
          kind: true,
          revenueMinor: true,
          teacherAmountMinor: true,
          platformAmountMinor: true,
          payoutId: true,
        },
      }),
      prisma.businessExpense.findMany({
        where: { status: "POSTED", isPlanned: false, expenseDate: { lt: until } },
        select: {
          id: true,
          expenseDate: true,
          amountMinor: true,
          taxMinor: true,
          paidMinor: true,
          paidDate: true,
          costBehaviour: true,
          recurrence: true,
          recurringTemplateId: true,
          campaignId: true,
          category: { select: { name: true, systemKey: true, budgetGroup: true } },
          department: { select: { name: true } },
        },
      }),
      prisma.salaryRecord.findMany({
        where: { status: { not: "VOID" } },
        select: { id: true, payrollMonth: true, payableMinor: true, paidMinor: true, paymentDate: true, employee: { select: { department: { select: { name: true } } } } },
      }),
      prisma.teacherPayout.findMany({ select: { id: true, mentorId: true, periodMonth: true, amountMinor: true, status: true, paidAt: true } }),
    ]);

    const capturedAt = (p: { capturedAt: Date | null; verifiedAt: Date | null; updatedAt: Date }) => p.capturedAt ?? p.verifiedAt ?? p.updatedAt;

    return {
      collections: payments.map((p) => ({
        paymentId: p.id,
        at: capturedAt(p),
        amountMinor: p.amountMinor,
        kind: p.demoBookingId ? "DEMO" : "PACKAGE",
        studentId: p.studentPackage?.studentId ?? p.demoBooking?.lead.convertedStudentId ?? null,
        studentPackageId: p.studentPackageId,
      })),
      sales: sales.map((s) => {
        const discount = s.cycleDiscountMinor + s.promoDiscountMinor;
        // basePriceMinor is the list price before discounts, excluding tax;
        // packages sold before the fee engine have none, so price − tax.
        const gross = s.basePriceMinor ?? s.priceMinor - s.taxMinor + discount;
        return {
          studentPackageId: s.id,
          at: s.activatedAt!,
          studentId: s.studentId,
          grossMinor: gross,
          discountMinor: discount,
          taxMinor: s.taxMinor,
          finalMinor: s.priceMinor,
          billingCycle: s.billingCycle,
          kind: s.kind,
          name: s.name,
        };
      }),
      refunds: [
        ...refundRows.map((r) => ({
          paymentId: r.paymentId,
          at: r.processedAt!,
          amountMinor: r.amountMinor,
          kind: (r.payment.demoBookingId ? "DEMO" : "PACKAGE") as "DEMO" | "PACKAGE",
          studentId: r.payment.studentPackage?.studentId ?? null,
        })),
        ...legacyRefunds.map((p) => ({
          paymentId: p.id,
          at: p.refundedAt!,
          amountMinor: p.refundedMinor ?? 0,
          kind: (p.demoBookingId ? "DEMO" : "PACKAGE") as "DEMO" | "PACKAGE",
          studentId: p.studentPackage?.studentId ?? null,
        })),
      ],
      gateway: gatewayRows.filter((g) => g.fee !== null).map((g) => ({ paymentId: g.id, at: g.at, feeMinor: Number(g.fee) })),
      earnings: earnings.map((e) => ({
        id: e.id,
        at: e.earnedAt,
        mentorId: e.mentorId,
        bookingId: e.bookingId,
        studentPackageId: e.studentPackageId,
        kind: e.kind,
        revenueMinor: e.revenueMinor,
        teacherMinor: e.teacherAmountMinor,
        platformMinor: e.platformAmountMinor,
        payoutId: e.payoutId,
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        dateKey: dateColumnToKey(e.expenseDate),
        group: expenseGroupOf(e.category),
        categoryName: e.category.name,
        departmentName: e.department?.name ?? null,
        campaignId: e.campaignId,
        costMinor: e.amountMinor + (policy.expenseTaxTreatment === "COST" ? e.taxMinor : 0),
        paidMinor: e.paidMinor,
        paidDateKey: e.paidDate ? dateColumnToKey(e.paidDate) : null,
        costBehaviour: e.costBehaviour,
        recurring: e.recurrence !== "NONE" || Boolean(e.recurringTemplateId),
      })),
      salaries: salaries.map((s) => ({
        id: s.id,
        month: s.payrollMonth,
        payableMinor: s.payableMinor,
        paidMinor: s.paidMinor,
        paymentDateKey: s.paymentDate ? dateColumnToKey(s.paymentDate) : null,
        departmentName: s.employee.department?.name ?? null,
      })),
      payouts: payouts.map((p) => ({ id: p.id, mentorId: p.mentorId, month: p.periodMonth, amountMinor: p.amountMinor, status: p.status, paidAt: p.paidAt })),
    };
  } catch (error) {
    rethrowSetup(error);
  }
}

export function expenseGroupOf(category: { systemKey: string | null; budgetGroup: string }): ExpenseGroup {
  if (category.systemKey === "GATEWAY") return "GATEWAY";
  if (category.systemKey === "SALARIES") return "SALARIES";
  return category.budgetGroup as ExpenseGroup;
}
