import { financeRoute, readJson } from "@/lib/finance/route";
import { saveEmployee } from "@/lib/finance/team";
import { employeeSchema } from "@/lib/finance/validation";

export const PATCH = financeRoute<{ id: string }>("payroll.manage", async ({ user, request, params }) =>
  saveEmployee(user.id, employeeSchema.parse(await readJson(request)), params.id),
);
