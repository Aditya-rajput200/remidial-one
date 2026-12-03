import { financeRoute, readJson } from "@/lib/finance/route";
import { saveCategory } from "@/lib/finance/expenses";
import { categorySchema } from "@/lib/finance/validation";

export const PATCH = financeRoute<{ id: string }>("finance.manage", async ({ user, request, params }) =>
  saveCategory(user.id, categorySchema.parse(await readJson(request)), params.id),
);
