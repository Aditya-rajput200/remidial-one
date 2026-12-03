import { financeRoute, readJson } from "@/lib/finance/route";
import { updateExpense } from "@/lib/finance/expenses";
import { expenseUpdateSchema } from "@/lib/finance/validation";

// No DELETE: a posted expense is voided (with a reason), never removed.
export const PATCH = financeRoute<{ id: string }>("finance.manage", async ({ user, request, params }) =>
  updateExpense(user.id, params.id, expenseUpdateSchema.parse(await readJson(request))),
);
