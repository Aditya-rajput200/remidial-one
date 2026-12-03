import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { buildOverview } from "@/lib/finance/overview";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range, previous } = rangeFromRequest(request);
  return buildOverview(range, previous);
});
