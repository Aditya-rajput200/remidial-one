import { financeRoute } from "@/lib/finance/route";
import { buildTrends } from "@/lib/finance/overview";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const months = request.nextUrl.searchParams.get("months") === "12" ? 12 : 6;
  return buildTrends(months);
});
