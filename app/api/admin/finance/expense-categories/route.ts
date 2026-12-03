import { financeRoute, readJson } from "@/lib/finance/route";
import { listCategories, saveCategory } from "@/lib/finance/expenses";
import { categorySchema } from "@/lib/finance/validation";

export const GET = financeRoute("finance.read", async () => ({ categories: await listCategories() }));

export const POST = financeRoute("finance.manage", async ({ user, request }) => saveCategory(user.id, categorySchema.parse(await readJson(request))));
