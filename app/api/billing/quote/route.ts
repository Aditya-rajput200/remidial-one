import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/rbac";
import { assertParentOf } from "@/lib/parents/overview";
import { quoteSchema } from "@/lib/validation/billing";
import { quotePlan } from "@/lib/billing/pricing";
import { getBillingPolicy, getBillingProfile } from "@/lib/billing/settings";

/** Live price for the checkout sheet (promo-code preview). Same server-side maths as create-order. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireRole("PARENT");
    const input = quoteSchema.parse(await request.json());
    await assertParentOf(user.id, input.studentId);
    const [policy, profile] = await Promise.all([getBillingPolicy(), getBillingProfile()]);
    const { quote, promo } = await quotePlan({ planId: input.planId, promoCode: input.promoCode, policy, profile, requireSelfServe: true });
    return NextResponse.json({ quote, promoCode: promo?.code ?? null });
  } catch (error) {
    return errorResponse(error);
  }
}
