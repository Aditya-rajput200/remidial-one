import "server-only";
import { readSetting, writeSetting } from "@/lib/settings/appSettings";
import { recordAuditLog } from "@/lib/audit/log";
import { DEFAULT_FINANCE_POLICY, FINANCE_POLICY_KEY, financePolicySchema, type FinancePolicy } from "@/lib/finance/policy";

/** The saved policy merged over defaults; an unreadable saved value falls back to defaults. */
export async function getFinancePolicy(): Promise<FinancePolicy & { saved: boolean; updatedAt: string | null }> {
  const read = await readSetting<Partial<FinancePolicy>>(FINANCE_POLICY_KEY);
  const merged = financePolicySchema.safeParse({ ...DEFAULT_FINANCE_POLICY, ...(read.value ?? {}) });
  return {
    ...(merged.success ? merged.data : DEFAULT_FINANCE_POLICY),
    saved: Boolean(read.value),
    updatedAt: read.updatedAt?.toISOString() ?? null,
  };
}

/** Saves the policy and writes the before/after to the audit log. */
export async function saveFinancePolicy(next: FinancePolicy, actorId: string, reason: string | null): Promise<FinancePolicy> {
  const parsed = financePolicySchema.parse(next);
  const before = await getFinancePolicy();
  await writeSetting(FINANCE_POLICY_KEY, parsed, actorId);
  await recordAuditLog({
    actorId,
    action: "finance.policy.update",
    resourceType: "AppSetting",
    resourceId: FINANCE_POLICY_KEY,
    metadata: { before: { ...before, saved: undefined, updatedAt: undefined }, after: parsed, reason },
  });
  return parsed;
}
