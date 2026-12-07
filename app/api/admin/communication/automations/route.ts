import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireAutomationManage, requireCommRead } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { automationSchema } from "@/lib/communication/validation";
import { saveAutomation } from "@/lib/communication/automationSave.server";

export async function GET() {
  try {
    await requireCommRead();
    const automations = await prisma.emailAutomation.findMany({
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { steps: true } } },
    });
    const ids = automations.map((a) => a.id);
    const [execs, sent] = await Promise.all([
      prisma.automationExecution.groupBy({ by: ["automationId", "status"], where: { automationId: { in: ids } }, _count: true }),
      prisma.emailMessageLog.groupBy({ by: ["automationId"], where: { automationId: { in: ids }, sentAt: { not: null } }, _count: true }),
    ]);
    return NextResponse.json({
      automations: automations.map((a) => {
        const byStatus = Object.fromEntries(execs.filter((e) => e.automationId === a.id).map((e) => [e.status, e._count]));
        return {
          ...a,
          stepCount: a._count.steps,
          executions: { active: (byStatus.RUNNING ?? 0) + (byStatus.WAITING ?? 0), completed: byStatus.COMPLETED ?? 0, failed: byStatus.FAILED ?? 0 },
          emailsSent: sent.find((s) => s.automationId === a.id)?._count ?? 0,
        };
      }),
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}

/** Saved as DRAFT; activation validates the flow (POST …/status). */
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAutomationManage();
    const input = automationSchema.parse(await request.json());
    const automation = await saveAutomation(input, user.id);
    await recordAuditLog({ actorId: user.id, action: "EMAIL_AUTOMATION_CREATED", resourceType: "EmailAutomation", resourceId: automation.id, metadata: { name: automation.name, trigger: automation.trigger } });
    return NextResponse.json({ automation }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
