import { NextRequest, NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit/log";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { submitWhatsAppTemplate } from "@/lib/communication/whatsapp.server";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const template = await submitWhatsAppTemplate(id);
    await recordAuditLog({ actorId: user.id, action: "WHATSAPP_TEMPLATE_SUBMIT", resourceType: "WhatsAppTemplate", resourceId: id, metadata: { metaStatus: template.metaStatus } });
    return NextResponse.json({ template });
  } catch (error) {
    return commErrorResponse(error);
  }
}
