import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { discountRuleSchema } from "@/lib/validation/billing";
import { listDiscountRules, saveDiscountRule } from "@/lib/billing/admin";

export async function GET() {
  try {
    await requirePermission("fees.manage");
    return NextResponse.json({ rules: await listDiscountRules() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("fees.manage");
    return NextResponse.json(await saveDiscountRule(actor.id, discountRuleSchema.parse(await request.json())), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
