import { financeRoute, readJson } from "@/lib/finance/route";
import { setLeadCampaign } from "@/lib/finance/marketingService";
import { leadAttributionSchema } from "@/lib/finance/validation";

export const PUT = financeRoute<{ id: string }>("marketing.manage", async ({ user, request, params }) =>
  setLeadCampaign(user.id, params.id, leadAttributionSchema.parse(await readJson(request)).campaignId),
);
