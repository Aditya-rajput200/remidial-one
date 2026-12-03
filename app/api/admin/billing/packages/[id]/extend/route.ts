import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { extendSchema } from "@/lib/validation/billing";
import { extendLotValidity } from "@/lib/billing/ledger";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("wallet.adjust");
    const lotId = (await params).id;
    const input = extendSchema.parse(await request.json());
    const result = await extendLotValidity({ lotId, newValidUntil: input.newValidUntil, reason: input.reason, actorId: actor.id });
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.PACKAGE_VALIDITY_EXTENDED,
      resourceType: "StudentPackage",
      resourceId: lotId,
      metadata: { from: result.previousValidUntil?.toISOString() ?? null, to: input.newValidUntil.toISOString(), reinstated: result.reinstated, reason: input.reason },
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
