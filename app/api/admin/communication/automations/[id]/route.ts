import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireAutomationManage, requireCommRead } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { automationSchema } from "@/lib/communication/validation";
import { automationProblems, saveAutomation } from "@/lib/communication/automationSave.server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    await requireCommRead();
    const { id } = await params;
    const automation = await prisma.emailAutomation.findUnique({ where: { id }, include: { steps: true } });
    if (!automation) throw new CommunicationError("Automation not found.", 404);
    const [executions, stepSends] = await Promise.all([
      prisma.automationExecution.findMany({ where: { automationId: id }, orderBy: { updatedAt: "desc" }, take: 50 }),
      prisma.emailMessageLog.groupBy({ by: ["automationStepKey"], where: { automationId: id, sentAt: { not: null } }, _count: true }),
    ]);
    return NextResponse.json({
      automation,
      executions,
      stepSends: Object.fromEntries(stepSends.map((s) => [s.automationStepKey ?? "", s._count])),
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireAutomationManage();
    const { id } = await params;
    const existing = await prisma.emailAutomation.findUnique({ where: { id }, select: { status: true } });
    if (!existing) throw new CommunicationError("Automation not found.", 404);
    const input = automationSchema.parse(await request.json());
    // A live automation must stay valid after every edit.
    if (existing.status === "ACTIVE") {
      const problems = automationProblems(input);
      if (problems.length) throw new CommunicationError(problems[0], 400, problems);
    }
    const automation = await saveAutomation(input, user.id, id);
    await recordAuditLog({ actorId: user.id, action: "EMAIL_AUTOMATION_UPDATED", resourceType: "EmailAutomation", resourceId: id });
    return NextResponse.json({ automation });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireAutomationManage();
    const { id } = await params;
    const existing = await prisma.emailAutomation.findUnique({ where: { id }, select: { name: true } });
    if (!existing) throw new CommunicationError("Automation not found.", 404);
    // Queued-but-unsent emails go with it; sent ones stay in the ledger (automationId → null).
    await prisma.emailMessageLog.updateMany({ where: { automationId: id, status: "QUEUED" }, data: { status: "CANCELLED", lastError: "Automation deleted" } });
    await prisma.emailAutomation.delete({ where: { id } });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_AUTOMATION_DELETED", resourceType: "EmailAutomation", resourceId: id, metadata: { name: existing.name } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return commErrorResponse(error);
  }
}
