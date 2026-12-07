import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCommRead, requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { whatsappTemplateSchema } from "@/lib/communication/validation";
import { whatsappTemplateData } from "@/lib/communication/templates.server";
import { whatsappConfigured } from "@/lib/communication/whatsapp.server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    await requireCommRead();
    const { id } = await params;
    const template = await prisma.whatsAppTemplate.findUnique({ where: { id } });
    if (!template) throw new CommunicationError("Template not found.", 404);
    return NextResponse.json({ template, configured: whatsappConfigured() });
  } catch (error) {
    return commErrorResponse(error);
  }
}

const statusOnly = z.object({ status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]) }).strict();

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const existing = await prisma.whatsAppTemplate.findUnique({ where: { id } });
    if (!existing) throw new CommunicationError("Template not found.", 404);
    const body = await request.json();
    const quick = statusOnly.safeParse(body);
    let data: Record<string, unknown>;
    if (quick.success) {
      data = { status: quick.data.status };
    } else {
      const input = whatsappTemplateSchema.parse(body);
      if (existing.metaTemplateId && (input.name !== existing.name || input.language !== existing.language)) {
        throw new CommunicationError("Name and language can't change after submission to Meta. Duplicate the template instead.");
      }
      data = whatsappTemplateData(input);
      const contentChanged = ["body", "headerText", "headerType", "footer", "category"].some((k) => JSON.stringify(data[k]) !== JSON.stringify(existing[k as keyof typeof existing])) ||
        JSON.stringify(data.buttons) !== JSON.stringify(existing.buttons);
      // Meta reviews content, so an edit needs re-approval before it can be sent.
      if (contentChanged && existing.metaStatus !== "NOT_SUBMITTED") data.metaStatus = "NOT_SUBMITTED";
    }
    const template = await prisma.whatsAppTemplate.update({ where: { id }, data: { ...data, updatedById: user.id } });
    await recordAuditLog({ actorId: user.id, action: quick.success ? "WHATSAPP_TEMPLATE_STATUS_CHANGED" : "WHATSAPP_TEMPLATE_UPDATED", resourceType: "WhatsAppTemplate", resourceId: id });
    return NextResponse.json({ template });
  } catch (error) {
    return commErrorResponse(error);
  }
}

/** Deletes locally. A template already on Meta stays in WhatsApp Manager — delete it there too if needed. */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const existing = await prisma.whatsAppTemplate.findUnique({ where: { id }, select: { name: true, metaTemplateId: true } });
    if (!existing) throw new CommunicationError("Template not found.", 404);
    await prisma.whatsAppTemplate.delete({ where: { id } });
    await recordAuditLog({ actorId: user.id, action: "WHATSAPP_TEMPLATE_DELETED", resourceType: "WhatsAppTemplate", resourceId: id, metadata: existing });
    return NextResponse.json({ ok: true, onMeta: Boolean(existing.metaTemplateId) });
  } catch (error) {
    return commErrorResponse(error);
  }
}
