import { financeRoute, readJson } from "@/lib/finance/route";
import { listEmployees, saveEmployee } from "@/lib/finance/team";
import { employeeSchema } from "@/lib/finance/validation";

// Employee rows carry salary terms, so reading them needs payroll.read.
export const GET = financeRoute("payroll.read", async ({ request }) => {
  const sp = request.nextUrl.searchParams;
  return { employees: await listEmployees({ status: sp.get("status") || undefined, departmentId: sp.get("departmentId") || undefined, q: sp.get("q")?.trim().slice(0, 100) || undefined }) };
});

export const POST = financeRoute("payroll.manage", async ({ user, request }) => saveEmployee(user.id, employeeSchema.parse(await readJson(request))));
