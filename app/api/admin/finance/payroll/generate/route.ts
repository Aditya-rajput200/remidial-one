import { financeRoute, readJson } from "@/lib/finance/route";
import { generatePayroll } from "@/lib/finance/team";
import { payrollGenerateSchema } from "@/lib/finance/validation";

export const POST = financeRoute(
  "payroll.manage",
  async ({ user, request }) => generatePayroll(user.id, payrollGenerateSchema.parse(await readJson(request)).payrollMonth),
  { limit: 20 },
);
