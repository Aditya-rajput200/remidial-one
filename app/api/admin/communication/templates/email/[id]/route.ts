import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCommRead, requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { emailTemplateSchema } from "@/lib/communication/validation";
import { emailTemplateData, emailTemplateUsage } from "@/lib/communication/templates.server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    await requireCommRead();
    const { id } = await params;
    const template = await prisma.emailTemplate.findUnique({ where: { id } });
    if (!template) throw new CommunicationError("Template not found.", 404);
    return NextResponse.json({ template, usage: await emailTemplateUsage(id) });
  } catch (error) {
    return commErrorResponse(error);
  }
}

const statusOnly = z.object({ status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]) }).strict();

/** Full update, or { status } alone to activate/deactivate. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const existing = await prisma.emailTemplate.findUnique({ where: { id } });
    if (!existing) throw new CommunicationError("Template not found.", 404);
    const body = await request.json();
    const quick = statusOnly.safeParse(body);
    const data = quick.success ? { status: quick.data.status } : { ...emailTemplateData(emailTemplateSchema.parse(body)), version: { increment: 1 } };
    const template = await prisma.emailTemplate.update({ where: { id }, data: { ...data, updatedById: user.id } });
    await recordAuditLog({
      actorId: user.id,
      action: quick.success ? "EMAIL_TEMPLATE_STATUS_CHANGED" : "EMAIL_TEMPLATE_UPDATED",
      resourceType: "EmailTemplate",
      resourceId: id,
      metadata: quick.success ? { from: existing.status, to: quick.data.status } : { version: template.version },
    });
    return NextResponse.json({ template });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const existing = await prisma.emailTemplate.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!existing) throw new CommunicationError("Template not found.", 404);
    const usage = await emailTemplateUsage(id);
    if (usage.automationSteps > 0) {
      throw new CommunicationError(`This template is used by ${usage.automationSteps} step(s) in active or paused automations. Replace it there first, or deactivate it instead.`, 409);
    }
    // Campaigns keep their own copy of the content, so deleting is safe for them.
    await prisma.emailTemplate.delete({ where: { id } });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_TEMPLATE_DELETED", resourceType: "EmailTemplate", resourceId: id, metadata: { name: existing.name } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return commErrorResponse(error);
  }
}
