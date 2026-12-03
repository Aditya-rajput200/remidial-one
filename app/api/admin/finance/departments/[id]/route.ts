import { financeRoute, readJson } from "@/lib/finance/route";
import { saveDepartment } from "@/lib/finance/team";
import { departmentSchema } from "@/lib/finance/validation";

export const PATCH = financeRoute<{ id: string }>("finance.manage", async ({ user, request, params }) =>
  saveDepartment(user.id, departmentSchema.parse(await readJson(request)), params.id),
);
