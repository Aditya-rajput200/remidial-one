import { financeRoute, readJson } from "@/lib/finance/route";
import { budgetVsActual, saveBudget } from "@/lib/finance/budgets";
import { budgetSchema } from "@/lib/finance/validation";
import { assertPeriodsOpen } from "@/lib/finance/periodLock";
import { isMonthKey, monthKeyOf } from "@/lib/finance/periods";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const raw = request.nextUrl.searchParams.get("month") ?? "";
  return budgetVsActual(isMonthKey(raw) ? raw : monthKeyOf(new Date()));
});

export const PUT = financeRoute("finance.manage", async ({ user, request }) => {
  const input = budgetSchema.parse(await readJson(request));
  await assertPeriodsOpen(input.periodMonth);
  return saveBudget(user.id, input);
});
