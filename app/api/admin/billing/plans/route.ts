import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { requireAnyPermission } from "@/lib/billing/auth";
import { planSchema } from "@/lib/validation/billing";
import { createPlan, listPlans } from "@/lib/billing/admin";

export async function GET() {
  try {
    await requireAnyPermission("fees.manage", "packages.manage", "payments.read");
    return NextResponse.json({ plans: await listPlans() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("fees.manage");
    const plan = await createPlan(actor.id, planSchema.parse(await request.json()));
    return NextResponse.json(plan, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
