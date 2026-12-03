import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { expenseAnalytics } from "@/lib/finance/expenses";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  return expenseAnalytics(range.fromKey, range.toKey);
});
