import { financeRoute, readJson } from "@/lib/finance/route";
import { createSalaryRecord, listPayroll, payrollSummary } from "@/lib/finance/team";
import { salaryRecordSchema } from "@/lib/finance/validation";
import { isMonthKey, monthKeyOf } from "@/lib/finance/periods";

export const GET = financeRoute("payroll.read", async ({ request }) => {
  const raw = request.nextUrl.searchParams.get("month") ?? "";
  const month = isMonthKey(raw) ? raw : monthKeyOf(new Date());
  const [rows, summary] = await Promise.all([listPayroll(month), payrollSummary(month)]);
  return { month, rows, summary };
});

export const POST = financeRoute("payroll.manage", async ({ user, request }) => createSalaryRecord(user.id, salaryRecordSchema.parse(await readJson(request))));
