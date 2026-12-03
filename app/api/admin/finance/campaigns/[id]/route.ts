import { financeRoute, readJson } from "@/lib/finance/route";
import { saveCampaign } from "@/lib/finance/marketingService";
import { campaignSchema } from "@/lib/finance/validation";

export const PATCH = financeRoute<{ id: string }>("marketing.manage", async ({ user, request, params }) =>
  saveCampaign(user.id, campaignSchema.parse(await readJson(request)), params.id),
);
