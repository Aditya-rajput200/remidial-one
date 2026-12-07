import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import type { Prisma } from "@/lib/generated/prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const t = await prisma.whatsAppTemplate.findUnique({ where: { id } });
    if (!t) throw new CommunicationError("Template not found.", 404);
    let name = `${t.name}_copy`.slice(0, 500);
    for (let i = 2; (await prisma.whatsAppTemplate.count({ where: { name, language: t.language } })) > 0; i += 1) name = `${t.name}_copy${i}`.slice(0, 500);
    const template = await prisma.whatsAppTemplate.create({
      data: {
        name,
        category: t.category,
        language: t.language,
        tag: t.tag,
        headerType: t.headerType,
        headerText: t.headerText,
        headerMediaUrl: t.headerMediaUrl,
        body: t.body,
        footer: t.footer,
        buttons: (t.buttons ?? []) as Prisma.InputJsonValue,
        variables: t.variables,
        variableExamples: (t.variableExamples ?? {}) as Prisma.InputJsonValue,
        status: "DRAFT",
        createdById: user.id,
        updatedById: user.id,
      },
    });
    await recordAuditLog({ actorId: user.id, action: "WHATSAPP_TEMPLATE_DUPLICATED", resourceType: "WhatsAppTemplate", resourceId: template.id, metadata: { from: id } });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
