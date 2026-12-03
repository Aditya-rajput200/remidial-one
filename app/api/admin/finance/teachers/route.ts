import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { teacherList } from "@/lib/finance/teachers";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  return teacherList(range);
});
