import { financeRoute, readJson } from "@/lib/finance/route";
import { listCampaigns, saveCampaign } from "@/lib/finance/marketingService";
import { campaignSchema } from "@/lib/finance/validation";

export const GET = financeRoute("marketing.read", async () => ({ campaigns: await listCampaigns() }));

export const POST = financeRoute("marketing.manage", async ({ user, request }) => saveCampaign(user.id, campaignSchema.parse(await readJson(request))));
