import "server-only";
import { ForbiddenError } from "@/lib/auth/errors";
import { getEffectivePermissions, requireUser } from "@/lib/auth/rbac";
import type { User } from "@/lib/generated/prisma/client";
import type { CommAudienceKey } from "@/lib/communication/constants";

/**
 * Backend enforcement of who may do what in Communication. Counsellors hold
 * communication.leads (Leads audience only); teachers hold nothing.
 */
export async function commAccess(user?: User) {
  const u = user ?? (await requireUser());
  const perms = await getEffectivePermissions(u.id, u.role);
  const has = (k: string) => perms.has(k as never);
  return {
    user: u,
    canRead: has("communication.read"),
    canTemplates: has("communication.templates"),
    canAllCampaigns: has("communication.campaigns"),
    canLeadCampaigns: has("communication.campaigns") || has("communication.leads"),
    canAutomations: has("communication.automations"),
    campaignAudiences: (has("communication.campaigns")
      ? ["LEADS", "STUDENTS", "TEACHERS", "ONBOARDED_TEACHERS"]
      : has("communication.leads")
        ? ["LEADS"]
        : []) as CommAudienceKey[],
  };
}

export async function requireCommRead() {
  const a = await commAccess();
  if (!a.canRead && !a.canLeadCampaigns) throw new ForbiddenError("Missing permission: communication.read");
  return a;
}

/** Throws unless the user may create/launch campaigns for `audience`. */
export async function requireCampaignAccess(audience?: CommAudienceKey | null) {
  const a = await commAccess();
  if (!a.canLeadCampaigns) throw new ForbiddenError("Missing permission: communication.campaigns");
  if (audience && !a.campaignAudiences.includes(audience)) {
    throw new ForbiddenError(`You can only send campaigns to: ${a.campaignAudiences.join(", ") || "no audiences"}`);
  }
  return a;
}

export async function requireTemplateManage() {
  const a = await commAccess();
  if (!a.canTemplates) throw new ForbiddenError("Missing permission: communication.templates");
  return a;
}

export async function requireAutomationManage() {
  const a = await commAccess();
  if (!a.canAutomations) throw new ForbiddenError("Missing permission: communication.automations");
  return a;
}
