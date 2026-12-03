import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { billingOverview, walletTransactions } from "@/lib/billing/queries";
import { BillingNotFoundError } from "@/lib/billing/errors";

/** Accepts a profile id or a student code (A01). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    await requirePermission("payments.read");
    const ref = (await params).studentId.trim();
    const s = await prisma.studentProfile.findFirst({ where: { OR: [{ id: ref }, { studentCode: ref.toUpperCase() }] }, select: { id: true } });
    if (!s) throw new BillingNotFoundError("Student not found");
    const [overview, transactions] = await Promise.all([billingOverview(s.id, "staff"), walletTransactions(s.id, 200)]);
    return NextResponse.json({ ...overview, transactions });
  } catch (error) {
    return errorResponse(error);
  }
}
