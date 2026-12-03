import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { walletAdjustSchema } from "@/lib/validation/billing";
import { adminAdjustCredits } from "@/lib/billing/ledger";
import { getBillingPolicy } from "@/lib/billing/settings";

/** Manual credit/debit with a mandatory reason. wallet.adjust (SUPER_ADMIN by default). */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("wallet.adjust");
    const input = walletAdjustSchema.parse(await request.json());
    const result = await adminAdjustCredits(await getBillingPolicy(), { ...input, actorId: actor.id });
    if (result.applied) {
      await recordAuditLog({
        actorId: actor.id,
        action: AUDIT_ACTIONS.WALLET_ADJUSTED,
        resourceType: "WalletTransaction",
        resourceId: result.id,
        metadata: { ...input, balanceAfter: result.balanceAfter },
      });
    }
    return NextResponse.json(result, { status: result.applied ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
