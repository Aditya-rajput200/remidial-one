import { financeRoute, rangeFromRequest, readJson } from "@/lib/finance/route";
import { createExpense, listExpenses } from "@/lib/finance/expenses";
import { expenseSchema } from "@/lib/finance/validation";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const kind = sp.get("kind");
  return listExpenses({
    fromKey: range.fromKey,
    toKey: range.toKey,
    categoryId: sp.get("categoryId") || undefined,
    departmentId: sp.get("departmentId") || undefined,
    paymentStatus: sp.get("payment") || undefined,
    status: sp.get("status") || undefined,
    kind: kind === "actual" || kind === "planned" || kind === "recurring" ? kind : undefined,
    q: sp.get("q")?.trim().slice(0, 100) || undefined,
    page: Math.max(1, Number(sp.get("page")) || 1),
    pageSize: Math.min(100, Math.max(5, Number(sp.get("pageSize")) || 25)),
  });
});

export const POST = financeRoute("finance.manage", async ({ user, request }) => createExpense(user.id, expenseSchema.parse(await readJson(request))), { limit: 90 });
