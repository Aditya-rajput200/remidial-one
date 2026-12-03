import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { runReconciliation } from "@/lib/finance/reconciliation";

export const GET = financeRoute(
  "finance.read",
  async ({ request }) => {
    const { range } = rangeFromRequest(request);
    return runReconciliation(range);
  },
  { limit: 30 },
);
