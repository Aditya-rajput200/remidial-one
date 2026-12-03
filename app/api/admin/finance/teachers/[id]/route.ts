import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { teacherDetail } from "@/lib/finance/teachers";

export const GET = financeRoute<{ id: string }>("finance.read", async ({ request, params }) => {
  const { range } = rangeFromRequest(request);
  return teacherDetail(params.id, range);
});
