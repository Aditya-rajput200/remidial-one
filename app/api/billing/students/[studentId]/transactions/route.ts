import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireUser } from "@/lib/auth/rbac";
import { assertCanViewStudentBilling, walletTransactions } from "@/lib/billing/queries";
import { resolveStudentRef } from "@/lib/billing/studentRef";

/** The class-credit ledger, newest first. Read-only for everyone. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireUser();
    const studentId = await resolveStudentRef(user, (await params).studentId);
    await assertCanViewStudentBilling(user, studentId);
    return NextResponse.json({ transactions: await walletTransactions(studentId) });
  } catch (error) {
    return errorResponse(error);
  }
}
