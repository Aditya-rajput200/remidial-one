import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { normalizeBillingPolicy } from "@/lib/billing/policy";
import { getBillingPolicy, getBillingProfile, saveBillingPolicy, saveBillingProfile } from "@/lib/billing/settings";

/** Billing policy (discount defaults, no-show rule, reminder schedule) + invoice seller profile. */
export async function GET() {
  try {
    await requirePermission("fees.manage");
    const [policy, profile] = await Promise.all([getBillingPolicy(), getBillingProfile()]);
    return NextResponse.json({ policy, profile, whatsappAvailable: false });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await requirePermission("fees.manage");
    const body = (await request.json()) as { policy?: unknown; profile?: unknown };
    const before = { policy: await getBillingPolicy(), profile: await getBillingProfile() };
    let policy = before.policy;
    if (body.policy !== undefined) {
      const next = normalizeBillingPolicy(body.policy);
      // No WhatsApp provider is connected: never let the toggle claim otherwise.
      policy = await saveBillingPolicy({ ...next, reminders: { ...next.reminders, whatsapp: false } }, actor.id);
    }
    const profile = body.profile !== undefined ? await saveBillingProfile(body.profile, actor.id) : before.profile;
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.BILLING_POLICY_UPDATED,
      resourceType: "AppSetting",
      resourceId: "billing_policy",
      metadata: { before, after: { policy, profile } },
    });
    return NextResponse.json({ policy, profile, whatsappAvailable: false });
  } catch (error) {
    return errorResponse(error);
  }
}
