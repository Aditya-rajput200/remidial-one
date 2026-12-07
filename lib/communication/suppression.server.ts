import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Suppression } from "@/lib/communication/recipients";

type Reason = "UNSUBSCRIBED" | "HARD_BOUNCE" | "COMPLAINT" | "MANUAL" | "INVALID";

const CHUNK = 5000;

/** Suppression rows for the given (lower-cased) addresses. */
export async function loadSuppressions(emails: string[]): Promise<Map<string, Suppression>> {
  const out = new Map<string, Suppression>();
  const unique = [...new Set(emails)];
  for (let i = 0; i < unique.length; i += CHUNK) {
    const rows = await prisma.emailUnsubscribe.findMany({
      where: { email: { in: unique.slice(i, i + CHUNK) } },
      select: { email: true, scope: true },
    });
    for (const r of rows) out.set(r.email, { scope: r.scope });
  }
  return out;
}

export async function loadConsent(emails: string[]): Promise<Map<string, boolean | null>> {
  const out = new Map<string, boolean | null>();
  const unique = [...new Set(emails)];
  for (let i = 0; i < unique.length; i += CHUNK) {
    const rows = await prisma.communicationPreference.findMany({
      where: { email: { in: unique.slice(i, i + CHUNK) } },
      select: { email: true, marketingConsent: true },
    });
    for (const r of rows) out.set(r.email, r.marketingConsent);
  }
  return out;
}

/**
 * Adds/strengthens a suppression. A MARKETING row is upgraded to ALL, never
 * the other way round. Also cancels anything still queued for the address
 * that the new scope forbids.
 */
export async function suppressEmail(input: {
  email: string;
  scope: "MARKETING" | "ALL";
  reason: Reason;
  source: string;
  campaignId?: string | null;
  messageId?: string | null;
  note?: string | null;
  actorId?: string | null;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.emailUnsubscribe.findUnique({ where: { email } });
  if (!existing) {
    await prisma.emailUnsubscribe
      .create({
        data: {
          email,
          scope: input.scope,
          reason: input.reason,
          source: input.source,
          campaignId: input.campaignId ?? null,
          messageId: input.messageId ?? null,
          note: input.note ?? null,
          createdById: input.actorId ?? null,
        },
      })
      .catch(async (error: { code?: string }) => {
        // Raced with another writer: fall through to the upgrade path.
        if (error?.code !== "P2002") throw error;
      });
  }
  if (existing && existing.scope === "MARKETING" && input.scope === "ALL") {
    await prisma.emailUnsubscribe.update({ where: { email }, data: { scope: "ALL", reason: input.reason, source: input.source } });
  }
  await prisma.emailMessageLog.updateMany({
    where: {
      toEmail: email,
      status: "QUEUED",
      ...(input.scope === "MARKETING" ? { purpose: "MARKETING" as const } : {}),
    },
    data: { status: "CANCELLED", lastError: `Suppressed: ${input.reason.toLowerCase()}` },
  });
}

export async function isSuppressedFor(email: string, purpose: "MARKETING" | "SERVICE"): Promise<boolean> {
  const row = await prisma.emailUnsubscribe.findUnique({ where: { email: email.trim().toLowerCase() }, select: { scope: true } });
  if (!row) return false;
  return row.scope === "ALL" || purpose === "MARKETING";
}
