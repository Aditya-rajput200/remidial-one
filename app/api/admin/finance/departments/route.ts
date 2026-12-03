import { financeRoute, readJson } from "@/lib/finance/route";
import { listDepartments, saveDepartment } from "@/lib/finance/team";
import { departmentSchema } from "@/lib/finance/validation";

export const GET = financeRoute("finance.read", async () => ({ departments: await listDepartments() }));

export const POST = financeRoute("finance.manage", async ({ user, request }) => saveDepartment(user.id, departmentSchema.parse(await readJson(request))));
