import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCommRead, requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { whatsappTemplateSchema } from "@/lib/communication/validation";
import { whatsappTemplateData } from "@/lib/communication/templates.server";
import { whatsappConfigured } from "@/lib/communication/whatsapp.server";

export async function GET(request: NextRequest) {
  try {
    await requireCommRead();
    const sp = request.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const category = sp.get("category");
    const status = sp.get("status");
    const templates = await prisma.whatsAppTemplate.findMany({
      where: {
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }, { tag: { contains: q, mode: "insensitive" } }] } : {}),
        ...(category && ["MARKETING", "UTILITY", "AUTHENTICATION"].includes(category) ? { category: category as "UTILITY" } : {}),
        ...(status && ["DRAFT", "ACTIVE", "INACTIVE"].includes(status) ? { status: status as "DRAFT" } : {}),
      },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ templates, configured: whatsappConfigured() });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireTemplateManage();
    const input = whatsappTemplateSchema.parse(await request.json());
    const clash = await prisma.whatsAppTemplate.findUnique({ where: { name_language: { name: input.name, language: input.language } } });
    if (clash) throw new CommunicationError(`A template named "${input.name}" already exists for ${input.language}.`, 409);
    const template = await prisma.whatsAppTemplate.create({
      data: { ...whatsappTemplateData(input), status: input.status ?? "DRAFT", createdById: user.id, updatedById: user.id },
    });
    await recordAuditLog({ actorId: user.id, action: "WHATSAPP_TEMPLATE_CREATED", resourceType: "WhatsAppTemplate", resourceId: template.id, metadata: { name: template.name } });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
