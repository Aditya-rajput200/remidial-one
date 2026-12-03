import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/rbac";
import { createOrderSchema } from "@/lib/validation/billing";
import { createCheckoutOrder } from "@/lib/billing/checkout";

export const runtime = "nodejs";

/**
 * Parent self-serve checkout: prices the plan on the server and creates a
 * Razorpay order. The body carries ids only — never an amount.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireRole("PARENT");
    const input = createOrderSchema.parse(await request.json());
    const order = await createCheckoutOrder(user, input);
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
