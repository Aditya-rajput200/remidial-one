import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

/**
 * Revenue summary from actual transaction rows only: package value from
 * StudentPackage snapshots, received/refunded from Payment rows by status.
 * Nothing here is typed in by hand or double-counted (one Payment row per
 * provider payment id — see the unique index).
 */
export async function GET() {
  try {
    await requirePermission("payments.read");
    // Package figures count package payments only; demo booking fees
    // (Payment.demoBookingId) are reported separately as demoFees.
    const pkgPay = { studentPackageId: { not: null } };
    const [value, paid, refunded, byStatus, recent, perStudent, demoFees] = await Promise.all([
      prisma.studentPackage.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { priceMinor: true } }),
      prisma.payment.aggregate({ where: { status: "PAID", ...pkgPay }, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.payment.aggregate({ where: { status: "REFUNDED", ...pkgPay }, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.studentPackage.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.payment.findMany({
        where: pkgPay,
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          amountMinor: true,
          currency: true,
          status: true,
          createdAt: true,
          verifiedAt: true,
          studentPackage: { select: { name: true, student: { select: { id: true, user: { select: { name: true } } } } } },
        },
      }),
      prisma.payment.groupBy({
        by: ["studentPackageId"],
        where: { status: "PAID", ...pkgPay },
        _sum: { amountMinor: true },
        orderBy: { _sum: { amountMinor: "desc" } },
        take: 10,
      }),
      prisma.payment.aggregate({ where: { status: "PAID", demoBookingId: { not: null } }, _sum: { amountMinor: true }, _count: { _all: true } }),
    ]);
    const pkgIds = perStudent.map((p) => p.studentPackageId).filter((v): v is string => v !== null);
    const pkgs = await prisma.studentPackage.findMany({
      where: { id: { in: pkgIds } },
      select: { id: true, student: { select: { id: true, user: { select: { name: true } } } } },
    });
    const byStudent = new Map<string, { studentId: string; name: string; paidMinor: number }>();
    for (const row of perStudent) {
      const pkg = pkgs.find((p) => p.id === row.studentPackageId);
      if (!pkg) continue;
      const cur = byStudent.get(pkg.student.id) ?? { studentId: pkg.student.id, name: pkg.student.user.name, paidMinor: 0 };
      cur.paidMinor += row._sum.amountMinor ?? 0;
      byStudent.set(pkg.student.id, cur);
    }
    const valueMinor = value._sum.priceMinor ?? 0;
    const paidMinor = paid._sum.amountMinor ?? 0;
    return NextResponse.json({
      totalValueMinor: valueMinor,
      receivedMinor: paidMinor,
      refundedMinor: refunded._sum.amountMinor ?? 0,
      outstandingMinor: Math.max(0, valueMinor - paidMinor),
      paidCount: paid._count._all,
      demoFees: { receivedMinor: demoFees._sum.amountMinor ?? 0, count: demoFees._count._all },
      packagesByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
      recentPayments: recent,
      topStudents: [...byStudent.values()].sort((a, b) => b.paidMinor - a.paidMinor),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
