import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCommRead, requireTemplateManage } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { emailTemplateSchema } from "@/lib/communication/validation";
import { emailTemplateData } from "@/lib/communication/templates.server";

/** Email template library. ?q=&category=&status= */
export async function GET(request: NextRequest) {
  try {
    await requireCommRead();
    const sp = request.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const category = sp.get("category");
    const status = sp.get("status");
    const templates = await prisma.emailTemplate.findMany({
      where: {
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
        ...(category ? { category } : {}),
        ...(status && ["DRAFT", "ACTIVE", "INACTIVE"].includes(status) ? { status: status as "DRAFT" } : {}),
      },
      orderBy: { updatedAt: "desc" },
      select: { id: true, name: true, category: true, purpose: true, subject: true, previewText: true, status: true, variables: true, version: true, updatedAt: true, createdAt: true },
    });
    return NextResponse.json({ templates });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireTemplateManage();
    const input = emailTemplateSchema.parse(await request.json());
    const template = await prisma.emailTemplate.create({
      data: { ...emailTemplateData(input), status: input.status ?? "DRAFT", createdById: user.id, updatedById: user.id },
    });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_TEMPLATE_CREATED", resourceType: "EmailTemplate", resourceId: template.id, metadata: { name: template.name } });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
