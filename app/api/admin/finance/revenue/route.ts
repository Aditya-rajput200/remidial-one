import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { buildRevenue } from "@/lib/finance/revenue";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range, previous } = rangeFromRequest(request);
  return buildRevenue(range, previous);
});
