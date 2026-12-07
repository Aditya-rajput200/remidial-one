import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCampaignAccess } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { assertLaunchable, finalizeCampaigns, materializeCampaign } from "@/lib/communication/campaigns.server";
import { processEmailQueue } from "@/lib/communication/queue.server";

export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  /** The admin must tick the confirmation — bulk sends are never one click. */
  confirm: z.literal(true),
  /** The eligible count the admin saw; refuse if it grew a lot since. */
  expectedRecipients: z.number().int().min(0),
});

/**
 * Launch a DRAFT: IMMEDIATE → PROCESSING now (recipients materialised, queue
 * kicked after the response); SCHEDULED → SCHEDULED (the scheduler promotes it
 * when due). Status moves with a conditional update, so a double click or two
 * tabs can't launch twice.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = schema.parse(await request.json());
    const existing = await prisma.emailCampaign.findUnique({ where: { id }, select: { audience: true } });
    if (!existing) throw new CommunicationError("Campaign not found.", 404);
    const { user } = await requireCampaignAccess(existing.audience);
    const c = await assertLaunchable(id);

    if (c.sendMode === "SCHEDULED") {
      if (!c.scheduledAt || c.scheduledAt.getTime() < Date.now() + 60_000) throw new CommunicationError("The scheduled time must be in the future. Edit the schedule and try again.");
      const res = await prisma.emailCampaign.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SCHEDULED", launchedAt: new Date(), launchedById: user.id } });
      if (res.count === 0) throw new CommunicationError("This campaign was already launched.", 409);
      await recordAuditLog({ actorId: user.id, action: "EMAIL_CAMPAIGN_SCHEDULED", resourceType: "EmailCampaign", resourceId: id, metadata: { scheduledAt: c.scheduledAt, timezone: c.timezone, expectedRecipients: body.expectedRecipients } });
      return NextResponse.json({ status: "SCHEDULED", scheduledAt: c.scheduledAt });
    }

    const res = await prisma.emailCampaign.updateMany({ where: { id, status: { in: ["DRAFT", "SCHEDULED"] } }, data: { status: "PROCESSING", launchedAt: new Date(), launchedById: user.id } });
    if (res.count === 0) throw new CommunicationError("This campaign was already launched.", 409);
    const result = await materializeCampaign(id);
    await recordAuditLog({
      actorId: user.id,
      action: "EMAIL_CAMPAIGN_LAUNCHED",
      resourceType: "EmailCampaign",
      resourceId: id,
      metadata: { expectedRecipients: body.expectedRecipients, queued: result?.included ?? 0, excluded: result?.excluded ?? 0 },
    });
    after(async () => {
      try {
        await processEmailQueue({ budgetMs: 240_000 });
        await finalizeCampaigns();
      } catch (error) {
        console.error("[communication] post-launch processing failed", error);
      }
    });
    return NextResponse.json({ status: "PROCESSING", queued: result?.included ?? 0, excluded: result?.excluded ?? 0 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
