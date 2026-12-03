import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { marketingAnalytics } from "@/lib/finance/marketingService";

export const GET = financeRoute("marketing.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  return marketingAnalytics(range);
});
