import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { sendWhatsAppTemplate } from "@/lib/communication/whatsapp.server";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ phone: z.string().min(6).max(20) });

/** Sends the approved template to one test number using its example values. */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireTemplateManage();
    if (!checkRateLimit(`wa-test:${user.id}`, 20, 3_600_000)) throw new RateLimitedError("Too many test messages — try again in an hour.");
    const { id } = await params;
    const { phone } = schema.parse(await request.json());
    const t = await prisma.whatsAppTemplate.findUnique({ where: { id }, select: { variableExamples: true } });
    if (!t) throw new CommunicationError("Template not found.", 404);
    const res = await sendWhatsAppTemplate(id, phone, (t.variableExamples ?? {}) as Record<string, string>);
    await recordAuditLog({ actorId: user.id, action: "WHATSAPP_TEST_SENT", resourceType: "WhatsAppTemplate", resourceId: id });
    return NextResponse.json({ ok: true, ...res });
  } catch (error) {
    return commErrorResponse(error);
  }
}
