import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { enrollmentFunnel } from "@/lib/finance/students";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  return enrollmentFunnel(range);
});
