import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit/log";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { installStarterLibrary } from "@/lib/communication/starterLibrary.server";

/**
 * Installs the starter email/WhatsApp templates and automation flows
 * (lib/communication/starterLibrary.ts). Idempotent by name. Automations are
 * only installed for admins who may manage them, and always as DRAFT.
 */
export async function POST() {
  try {
    const access = await requireTemplateManage();
    const result = await installStarterLibrary(access.user.id, { automations: access.canAutomations });
    await recordAuditLog({
      actorId: access.user.id,
      action: "COMMUNICATION_STARTER_LIBRARY_INSTALLED",
      resourceType: "EmailTemplate",
      resourceId: "starter-library",
      metadata: {
        emailTemplates: result.emailTemplates.created.length,
        whatsappTemplates: result.whatsappTemplates.created.length,
        automations: result.automations.created.length,
        problems: result.problems.length,
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return commErrorResponse(error);
  }
}
