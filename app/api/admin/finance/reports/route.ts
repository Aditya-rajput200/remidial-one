import { financeRoute } from "@/lib/finance/route";
import { REPORTS } from "@/lib/finance/reports";
import { getEffectivePermissions } from "@/lib/auth/rbac";

/** The report catalogue, limited to reports this user may open. */
export const GET = financeRoute("finance.read", async ({ user }) => {
  const perms = await getEffectivePermissions(user.id, user.role);
  return { reports: REPORTS.filter((r) => perms.has(r.permission)), canExport: perms.has("reports.export") };
});
