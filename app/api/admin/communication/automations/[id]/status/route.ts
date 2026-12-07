import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireAutomationManage } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { automationProblems } from "@/lib/communication/automationSave.server";
import { automationSchema } from "@/lib/communication/validation";
import { getEmailProvider } from "@/lib/communication/provider/resend";
import { getCommunicationSettings } from "@/lib/communication/settings.server";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ status: z.enum(["ACTIVE", "PAUSED"]) });

/**
 * Activate / pause / resume. First activation sets the trigger watermark to
 * now, so turning an automation on never emails contacts from before.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireAutomationManage();
    const { id } = await params;
    const { status } = schema.parse(await request.json());
    const a = await prisma.emailAutomation.findUnique({ where: { id }, include: { steps: true } });
    if (!a) throw new CommunicationError("Automation not found.", 404);

    if (status === "ACTIVE") {
      const input = automationSchema.parse({
        name: a.name,
        description: a.description,
        audience: a.audience,
        trigger: a.trigger,
        triggerConfig: a.triggerConfig ?? null,
        entryFilter: a.entryFilter ?? null,
        purpose: a.purpose,
        fromName: a.fromName,
        replyTo: a.replyTo,
        entryStepKey: a.entryStepKey,
        steps: a.steps.map((s) => ({ key: s.key, type: s.type, templateId: s.templateId, waitMinutes: s.waitMinutes, condition: s.condition ?? null, nextKey: s.nextKey, trueKey: s.trueKey, falseKey: s.falseKey })),
      });
      const problems = automationProblems(input);
      if (problems.length) throw new CommunicationError(problems[0], 400, problems);
      const inactive = await prisma.emailTemplate.count({ where: { id: { in: a.steps.map((s) => s.templateId).filter((t): t is string => !!t) }, status: { not: "ACTIVE" } } });
      if (inactive) throw new CommunicationError("Activate every email template used in this automation first.");
      if (!getEmailProvider().isConfigured()) throw new CommunicationError("Email provider isn't configured (RESEND_API_KEY).", 503);
      if (!(await getCommunicationSettings()).defaultFromEmail) throw new CommunicationError("Set a default sender email in Communication settings first.");
    }

    const now = new Date();
    const automation = await prisma.emailAutomation.update({
      where: { id },
      data: status === "ACTIVE" ? { status, ...(a.activatedAt ? {} : { activatedAt: now, cursorAt: now }) } : { status },
    });
    await recordAuditLog({ actorId: user.id, action: status === "ACTIVE" ? "EMAIL_AUTOMATION_ACTIVATED" : "EMAIL_AUTOMATION_PAUSED", resourceType: "EmailAutomation", resourceId: id });
    return NextResponse.json({ automation });
  } catch (error) {
    return commErrorResponse(error);
  }
}
