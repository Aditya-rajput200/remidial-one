import "server-only";
import { prisma } from "@/lib/db/prisma";
import { suppressEmail } from "@/lib/communication/suppression.server";
import { verifyUnsubscribeToken } from "@/lib/communication/unsubscribeToken";

/** Applies an unsubscribe link/one-click. scope MARKETING keeps service mail (fees, schedules). */
export async function applyUnsubscribe(token: string, scope: "MARKETING" | "ALL", source: "link" | "one-click") {
  const parsed = verifyUnsubscribeToken(token);
  if (!parsed) return null;
  let campaignId: string | null = null;
  if (parsed.messageId) {
    const m = await prisma.emailMessageLog.findUnique({ where: { id: parsed.messageId }, select: { id: true, campaignId: true, toEmail: true, unsubscribedAt: true } });
    if (m && m.toEmail === parsed.email) {
      campaignId = m.campaignId;
      if (!m.unsubscribedAt) await prisma.emailMessageLog.update({ where: { id: m.id }, data: { unsubscribedAt: new Date() } });
    }
  }
  await suppressEmail({ email: parsed.email, scope, reason: "UNSUBSCRIBED", source, campaignId, messageId: parsed.messageId });
  await prisma.communicationPreference.upsert({
    where: { email: parsed.email },
    create: { email: parsed.email, marketingConsent: false, consentSource: `unsubscribe:${source}`, consentAt: new Date() },
    update: { marketingConsent: false, consentSource: `unsubscribe:${source}`, consentAt: new Date() },
  });
  return parsed.email;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, 2)}${"•".repeat(Math.max(1, user.length - 2))}@${domain}`;
}
