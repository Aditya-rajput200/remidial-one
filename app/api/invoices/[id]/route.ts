import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadAccessibleInvoice } from "@/lib/payments/invoices";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const invoice = await loadAccessibleInvoice(id, user);
    return NextResponse.json({ invoice });
  } catch (error) {
    return errorResponse(error);
  }
}
