import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCampaignAccess } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { processEmailQueue } from "@/lib/communication/queue.server";
import { finalizeCampaigns } from "@/lib/communication/campaigns.server";

export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ action: z.enum(["pause", "resume", "cancel", "duplicate", "retry_failed"]) });

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { action } = schema.parse(await request.json());
    const c = await prisma.emailCampaign.findUnique({ where: { id } });
    if (!c) throw new CommunicationError("Campaign not found.", 404);
    const { user } = await requireCampaignAccess(c.audience);
    const audit = (a: string, metadata?: Record<string, unknown>) =>
      recordAuditLog({ actorId: user.id, action: a, resourceType: "EmailCampaign", resourceId: id, metadata });

    if (action === "pause") {
      const r = await prisma.emailCampaign.updateMany({ where: { id, status: { in: ["PROCESSING", "SCHEDULED"] } }, data: { status: "PAUSED", pausedAt: new Date() } });
      if (!r.count) throw new CommunicationError("Only sending or scheduled campaigns can be paused.", 409);
      await audit("EMAIL_CAMPAIGN_PAUSED");
      return NextResponse.json({ status: "PAUSED" });
    }

    if (action === "resume") {
      // Not yet materialised + time still ahead → back to SCHEDULED; otherwise send.
      const next = !c.startedAt && c.sendMode === "SCHEDULED" && c.scheduledAt && c.scheduledAt > new Date() ? "SCHEDULED" : "PROCESSING";
      const r = await prisma.emailCampaign.updateMany({ where: { id, status: "PAUSED" }, data: { status: next, pausedAt: null } });
      if (!r.count) throw new CommunicationError("Only paused campaigns can be resumed.", 409);
      await audit("EMAIL_CAMPAIGN_RESUMED", { status: next });
      if (next === "PROCESSING") {
        after(async () => {
          await processEmailQueue({ budgetMs: 240_000 }).catch((e) => console.error(e));
          await finalizeCampaigns().catch((e) => console.error(e));
        });
      }
      return NextResponse.json({ status: next });
    }

    if (action === "cancel") {
      const r = await prisma.emailCampaign.updateMany({ where: { id, status: { in: ["SCHEDULED", "PAUSED", "PROCESSING"] } }, data: { status: "CANCELLED", completedAt: new Date() } });
      if (!r.count) throw new CommunicationError("This campaign can't be cancelled now.", 409);
      const dropped = await prisma.emailMessageLog.updateMany({ where: { campaignId: id, status: "QUEUED" }, data: { status: "CANCELLED", lastError: "Campaign cancelled" } });
      await audit("EMAIL_CAMPAIGN_CANCELLED", { unsentCancelled: dropped.count });
      return NextResponse.json({ status: "CANCELLED", unsentCancelled: dropped.count });
    }

    if (action === "retry_failed") {
      if (c.status !== "COMPLETED" && c.status !== "FAILED" && c.status !== "PROCESSING") throw new CommunicationError("Retry is available once the campaign has sent.", 409);
      // Only messages the provider never accepted (no sentAt) — never re-sends a delivered one.
      const r = await prisma.emailMessageLog.updateMany({
        where: { campaignId: id, status: "FAILED", sentAt: null, bouncedAt: null },
        data: { status: "QUEUED", attempts: 0, nextAttemptAt: null, failedAt: null, lastError: null },
      });
      if (r.count) {
        await prisma.emailCampaign.update({ where: { id }, data: { status: "PROCESSING", completedAt: null, failureReason: null } });
        after(async () => {
          await processEmailQueue({ budgetMs: 240_000 }).catch((e) => console.error(e));
          await finalizeCampaigns().catch((e) => console.error(e));
        });
      }
      await audit("EMAIL_CAMPAIGN_RETRY_FAILED", { requeued: r.count });
      return NextResponse.json({ requeued: r.count });
    }

    // duplicate → new DRAFT with the same audience, content and sender.
    const copy = await prisma.emailCampaign.create({
      data: {
        name: `Copy of ${c.name}`.slice(0, 150),
        description: c.description,
        audience: c.audience,
        audienceConfig: c.audienceConfig as Prisma.InputJsonValue,
        templateId: c.templateId,
        content: c.content as Prisma.InputJsonValue,
        purpose: c.purpose,
        fromName: c.fromName,
        fromEmail: c.fromEmail,
        replyTo: c.replyTo,
        sendMode: "IMMEDIATE",
        timezone: c.timezone,
        status: "DRAFT",
        duplicatedFromId: c.id,
        createdById: user.id,
      },
    });
    await audit("EMAIL_CAMPAIGN_DUPLICATED", { newId: copy.id });
    return NextResponse.json({ campaign: copy }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
