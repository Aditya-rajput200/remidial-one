import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { previewSchema } from "@/lib/validation/billing";
import { previewProfitability } from "@/lib/billing/admin";
import { getBillingPolicy } from "@/lib/billing/settings";

/** Profitability estimate for a price + discount, shown before a discount goes live. */
export async function POST(request: NextRequest) {
  try {
    await requirePermission("fees.manage");
    const input = previewSchema.parse(await request.json());
    return NextResponse.json(
      previewProfitability(await getBillingPolicy(), {
        priceMinor: input.price,
        discountBps: input.discountBps,
        promoPercentBps: input.promoPercentBps,
        teacherShareBps: input.teacherShareBps,
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
