import { financeRoute, readJson } from "@/lib/finance/route";
import { upsertCampaignMetric } from "@/lib/finance/marketingService";
import { campaignMetricSchema } from "@/lib/finance/validation";

export const POST = financeRoute<{ id: string }>("marketing.manage", async ({ user, request, params }) =>
  upsertCampaignMetric(user.id, params.id, campaignMetricSchema.parse(await readJson(request))),
);
