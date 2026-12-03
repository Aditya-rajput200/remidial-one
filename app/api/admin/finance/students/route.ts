import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { studentAnalytics } from "@/lib/finance/students";
import { getFinancePolicy } from "@/lib/finance/policy.server";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range, previous } = rangeFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const pick = (k: string) => sp.get(k)?.trim().slice(0, 100) || undefined;
  const policy = await getFinancePolicy();
  return studentAnalytics(range, previous, { grade: pick("grade"), subjectId: pick("subjectId"), mentorId: pick("mentorId"), packageName: pick("package") }, policy);
});
