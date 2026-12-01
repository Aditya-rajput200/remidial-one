import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { retryLoggedEmail } from "@/lib/email/deliver";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";

// Retry a failed, logged email (demo confirmations). The booking itself was
// saved when the email first failed; this only re-sends.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("demos.manage");
    const { id } = await params;
    const status = await retryLoggedEmail(id);
    if (status === "NOT_FOUND") return NextResponse.json({ error: "Email record not found" }, { status: 404 });
    await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.EMAIL_RETRIED, resourceType: "EmailDeliveryLog", resourceId: id, metadata: { status } });
    if (status === "FAILED") {
      return NextResponse.json({ error: "The email provider refused it again. Check the address or the email settings." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
