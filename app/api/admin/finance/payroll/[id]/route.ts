import { financeRoute, readJson } from "@/lib/finance/route";
import { updateSalaryRecord } from "@/lib/finance/team";
import { salaryUpdateSchema } from "@/lib/finance/validation";

export const PATCH = financeRoute<{ id: string }>("payroll.manage", async ({ user, request, params }) =>
  updateSalaryRecord(user.id, params.id, salaryUpdateSchema.parse(await readJson(request))),
);
