import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { adminBillingOverview } from "@/lib/billing/queries";
import { isRazorpayConfigured, isRazorpayTestMode, isRazorpayWebhookConfigured } from "@/lib/payments/razorpay";

export async function GET() {
  try {
    await requirePermission("payments.read");
    return NextResponse.json({
      ...(await adminBillingOverview()),
      gateway: { configured: isRazorpayConfigured(), webhook: isRazorpayWebhookConfigured(), testMode: isRazorpayTestMode() },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
