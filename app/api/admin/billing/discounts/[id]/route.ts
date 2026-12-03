import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { discountRuleSchema } from "@/lib/validation/billing";
import { saveDiscountRule } from "@/lib/billing/admin";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("fees.manage");
    return NextResponse.json(await saveDiscountRule(actor.id, discountRuleSchema.parse(await request.json()), (await params).id));
  } catch (error) {
    return errorResponse(error);
  }
}
