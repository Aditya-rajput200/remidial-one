import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCampaignAccess, requireCommRead } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { campaignSchema } from "@/lib/communication/validation";
import { campaignData } from "@/lib/communication/campaignDto.server";
import { campaignStats } from "@/lib/communication/campaigns.server";

type Ctx = { params: Promise<{ id: string }> };

/** Campaign detail: config, stats, exclusion breakdown, recipients page, failures. ?page=&status= */
export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const access = await requireCommRead();
    const { id } = await params;
    const campaign = await prisma.emailCampaign.findUnique({ where: { id }, include: { template: { select: { id: true, name: true, status: true } } } });
    if (!campaign) throw new CommunicationError("Campaign not found.", 404);
    if (!access.campaignAudiences.includes(campaign.audience) && !(access.canRead && access.canAllCampaigns)) throw new CommunicationError("Campaign not found.", 404);
    const sp = request.nextUrl.searchParams;
    const page = Math.max(0, Number(sp.get("page")) || 0);
    const filter = sp.get("filter"); // included | excluded | failed | bounced | opened
    const recipientWhere = {
      campaignId: id,
      ...(filter === "included" ? { status: "INCLUDED" as const } : {}),
      ...(filter === "excluded" ? { status: "EXCLUDED" as const } : {}),
      ...(filter === "failed" ? { message: { status: "FAILED" as const } } : {}),
      ...(filter === "bounced" ? { message: { bouncedAt: { not: null } } } : {}),
      ...(filter === "opened" ? { message: { openedAt: { not: null } } } : {}),
    };
    const [stats, exclusions, recipients, recipientTotal, createdBy] = await Promise.all([
      campaignStats([id]),
      prisma.campaignRecipient.groupBy({ by: ["exclusionReason"], where: { campaignId: id, status: "EXCLUDED" }, _count: true }),
      prisma.campaignRecipient.findMany({
        where: recipientWhere,
        orderBy: { createdAt: "asc" },
        skip: page * 50,
        take: 50,
        select: {
          id: true, contactType: true, contactId: true, email: true, name: true, status: true, exclusionReason: true, missingVariables: true,
          message: { select: { id: true, status: true, sentAt: true, deliveredAt: true, openedAt: true, clickedAt: true, bouncedAt: true, failedAt: true, lastError: true, attempts: true } },
        },
      }),
      prisma.campaignRecipient.count({ where: recipientWhere }),
      campaign.createdById ? prisma.user.findUnique({ where: { id: campaign.createdById }, select: { name: true } }) : null,
    ]);
    return NextResponse.json({
      campaign: { ...campaign, createdByName: createdBy?.name ?? null },
      stats: stats.get(id),
      exclusions: exclusions.map((e) => ({ reason: e.exclusionReason, count: e._count })),
      recipients,
      recipientTotal,
      page,
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}

/** Edit a DRAFT or SCHEDULED campaign (a scheduled one goes back to draft). */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = campaignSchema.parse(await request.json());
    const { user } = await requireCampaignAccess(input.audience);
    const existing = await prisma.emailCampaign.findUnique({ where: { id }, select: { status: true, audience: true } });
    if (!existing) throw new CommunicationError("Campaign not found.", 404);
    await requireCampaignAccess(existing.audience);
    if (existing.status !== "DRAFT" && existing.status !== "SCHEDULED") throw new CommunicationError("Only draft or scheduled campaigns can be edited.", 409);
    const updated = await prisma.emailCampaign.updateMany({
      where: { id, status: { in: ["DRAFT", "SCHEDULED"] } },
      data: { ...campaignData(input, { requireFutureSchedule: false }), status: "DRAFT" },
    });
    if (updated.count === 0) throw new CommunicationError("The campaign started sending while you were editing it.", 409);
    await recordAuditLog({ actorId: user.id, action: "EMAIL_CAMPAIGN_UPDATED", resourceType: "EmailCampaign", resourceId: id });
    return NextResponse.json({ campaign: await prisma.emailCampaign.findUnique({ where: { id } }) });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const existing = await prisma.emailCampaign.findUnique({ where: { id }, select: { status: true, audience: true, name: true } });
    if (!existing) throw new CommunicationError("Campaign not found.", 404);
    const { user } = await requireCampaignAccess(existing.audience);
    const deleted = await prisma.emailCampaign.deleteMany({ where: { id, status: "DRAFT" } });
    if (deleted.count === 0) throw new CommunicationError("Only drafts can be deleted. Cancel a scheduled campaign instead — sent campaigns are kept for the record.", 409);
    await recordAuditLog({ actorId: user.id, action: "EMAIL_CAMPAIGN_DELETED", resourceType: "EmailCampaign", resourceId: id, metadata: { name: existing.name } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return commErrorResponse(error);
  }
}
