import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { requireAnyPermission } from "@/lib/billing/auth";
import { planUpdateSchema } from "@/lib/validation/billing";
import { planRevisions, updatePlan } from "@/lib/billing/admin";

/** Price history of one plan. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAnyPermission("fees.manage", "payments.read");
    return NextResponse.json({ revisions: await planRevisions((await params).id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("fees.manage");
    return NextResponse.json(await updatePlan(actor.id, (await params).id, planUpdateSchema.parse(await request.json())));
  } catch (error) {
    return errorResponse(error);
  }
}
