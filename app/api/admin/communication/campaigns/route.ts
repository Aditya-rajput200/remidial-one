import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { requireCampaignAccess, requireCommRead } from "@/lib/communication/access.server";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { campaignSchema } from "@/lib/communication/validation";
import { campaignData } from "@/lib/communication/campaignDto.server";
import { campaignStats } from "@/lib/communication/campaigns.server";

/** Campaign list with live ledger stats. ?q=&status=&audience=&from=&to= */
export async function GET(request: NextRequest) {
  try {
    const access = await requireCommRead();
    const sp = request.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const status = sp.get("status");
    const audience = sp.get("audience");
    const from = sp.get("from");
    const to = sp.get("to");
    const visible = access.canRead && access.canAllCampaigns ? undefined : access.campaignAudiences;
    const where: Prisma.EmailCampaignWhereInput = {
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { status: status as "DRAFT" } : {}),
      ...(audience ? { audience: audience as "LEADS" } : {}),
      ...(visible ? { audience: { in: visible.filter((a) => !audience || a === audience) } } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lt: new Date(new Date(to).getTime() + 86_400_000) } : {}) } } : {}),
    };
    const campaigns = await prisma.emailCampaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, name: true, description: true, audience: true, status: true, sendMode: true, scheduledAt: true, timezone: true,
        totalRecipients: true, eligibleCount: true, excludedCount: true, createdAt: true, launchedAt: true, completedAt: true,
        failureReason: true, content: true, template: { select: { id: true, name: true } },
      },
    });
    const stats = await campaignStats(campaigns.map((c) => c.id));
    return NextResponse.json({
      campaigns: campaigns.map(({ content, ...c }) => ({ ...c, subject: (content as { subject?: string }).subject ?? "", stats: stats.get(c.id) })),
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}

/** Creates a DRAFT. Launching is a separate, explicitly confirmed call. */
export async function POST(request: NextRequest) {
  try {
    const input = campaignSchema.parse(await request.json());
    const { user } = await requireCampaignAccess(input.audience);
    if (input.templateId && !(await prisma.emailTemplate.count({ where: { id: input.templateId } }))) throw new CommunicationError("That template no longer exists.");
    const campaign = await prisma.emailCampaign.create({ data: { ...campaignData(input, { requireFutureSchedule: false }), status: "DRAFT", createdById: user.id } });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_CAMPAIGN_CREATED", resourceType: "EmailCampaign", resourceId: campaign.id, metadata: { name: campaign.name, audience: campaign.audience } });
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}
