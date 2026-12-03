import { z } from "zod";
import { financeRoute, readJson } from "@/lib/finance/route";
import { generateRecurringExpenses } from "@/lib/finance/expenses";

const schema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });

export const POST = financeRoute("finance.manage", async ({ user, request }) => generateRecurringExpenses(user.id, schema.parse(await readJson(request)).month), { limit: 20 });
