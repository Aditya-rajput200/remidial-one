import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { copyName } from "@/lib/communication/templates.server";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    const { id } = await params;
    const t = await prisma.emailTemplate.findUnique({ where: { id } });
    if (!t) throw new CommunicationError("Template not found.", 404);
    const name = await copyName(t.name, async (n) => (await prisma.emailTemplate.count({ where: { name: n } })) > 0);
    const { id: _id, createdAt: _c, updatedAt: _u, version: _v, ...rest } = t;
    const template = await prisma.emailTemplate.create({ data: { ...rest, name, status: "DRAFT", createdById: user.id, updatedById: user.id } });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_TEMPLATE_DUPLICATED", resourceType: "EmailTemplate", resourceId: template.id, metadata: { from: id } });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
