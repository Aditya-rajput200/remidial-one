import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { cancelPackage } from "@/lib/payments/packages";
import { loadPackageBalance } from "@/lib/payments/balance";
import { cancelPackageSchema } from "@/lib/validation/payments";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("payments.read");
    const { id } = await params;
    const balance = await loadPackageBalance(id);
    if (!balance) return NextResponse.json({ error: "Package not found" }, { status: 404 });
    return NextResponse.json({ package: balance });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Cancels a package. Not a refund — moving money back needs `payments.refund`
 * and is deliberately not implemented, so a counsellor can never reverse a
 * verified transaction (brief §6).
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("packages.manage");
    const { id } = await params;
    const { reason } = cancelPackageSchema.parse(await request.json());
    const result = await cancelPackage(actor, id, reason);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
