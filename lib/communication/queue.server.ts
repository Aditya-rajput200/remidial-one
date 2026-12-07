import "server-only";
import { prisma } from "@/lib/db/prisma";
import { appUrl } from "@/lib/email/app-url";
import { UNSUBSCRIBE_PLACEHOLDER } from "@/lib/communication/emailLayout";
import { getCommunicationSettings } from "@/lib/communication/settings.server";
import { isSuppressedFor } from "@/lib/communication/suppression.server";
import { createUnsubscribeToken } from "@/lib/communication/unsubscribeToken";
import { nextRetryAt, sendIntervalMs } from "@/lib/communication/schedule";
import { getEmailProvider } from "@/lib/communication/provider/resend";
import type { EmailProvider } from "@/lib/communication/provider/types";
import { hasUnresolvedTokens } from "@/lib/communication/variables";

const STALE_LOCK_MS = 15 * 60_000;
const BATCH = 25;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type QueueRunResult = { claimed: number; sent: number; retried: number; failed: number; cancelled: number; skipped?: string };

/**
 * Claims up to BATCH due messages, atomically, skipping rows another worker
 * holds — two overlapping cron runs can never pick the same message.
 * Messages of paused/cancelled campaigns or paused automations stay QUEUED.
 */
async function claimBatch(limit: number): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE "EmailMessageLog" m
    SET status = 'SENDING', "lockedAt" = now(), attempts = m.attempts + 1, "updatedAt" = now()
    WHERE m.id IN (
      SELECT e.id FROM "EmailMessageLog" e
      LEFT JOIN "EmailCampaign" c ON c.id = e."campaignId"
      LEFT JOIN "EmailAutomation" a ON a.id = e."automationId"
      WHERE e.status = 'QUEUED'
        AND (e."nextAttemptAt" IS NULL OR e."nextAttemptAt" <= now())
        AND (e."campaignId" IS NULL OR c.status = 'PROCESSING')
        AND (e."automationId" IS NULL OR a.status = 'ACTIVE')
      ORDER BY e."createdAt"
      LIMIT ${limit}
      FOR UPDATE OF e SKIP LOCKED
    )
    RETURNING m.id`;
  return rows.map((r) => r.id);
}

/** A worker that died mid-send leaves SENDING rows; requeue them (the provider idempotency key prevents a double send). */
async function releaseStaleLocks(maxAttempts: number) {
  const cutoff = new Date(Date.now() - STALE_LOCK_MS);
  await prisma.emailMessageLog.updateMany({
    where: { status: "SENDING", lockedAt: { lt: cutoff }, attempts: { gte: maxAttempts } },
    data: { status: "FAILED", failedAt: new Date(), lastError: "Worker stopped mid-send too many times." },
  });
  await prisma.emailMessageLog.updateMany({
    where: { status: "SENDING", lockedAt: { lt: cutoff } },
    data: { status: "QUEUED", lockedAt: null },
  });
}

export function unsubscribeUrlFor(email: string, messageId: string): string {
  return appUrl(`/unsubscribe/${createUnsubscribeToken(email, messageId)}`);
}

export async function sendOne(id: string, provider: EmailProvider, maxAttempts: number): Promise<"sent" | "retried" | "failed" | "cancelled"> {
  const m = await prisma.emailMessageLog.findUnique({ where: { id } });
  if (!m || m.status !== "SENDING") return "cancelled";

  if (await isSuppressedFor(m.toEmail, m.purpose)) {
    await prisma.emailMessageLog.update({ where: { id }, data: { status: "CANCELLED", lockedAt: null, lastError: "Address unsubscribed or suppressed before sending." } });
    return "cancelled";
  }

  const unsubscribeUrl = unsubscribeUrlFor(m.toEmail, m.id);
  const oneClickUrl = appUrl(`/api/communication/unsubscribe?t=${encodeURIComponent(createUnsubscribeToken(m.toEmail, m.id))}`);
  const html = m.html.split(UNSUBSCRIBE_PLACEHOLDER).join(unsubscribeUrl);

  // Last line of defence: never hand the provider an unresolved {{token}}.
  if (hasUnresolvedTokens(m.subject) || hasUnresolvedTokens(html)) {
    await prisma.emailMessageLog.update({
      where: { id },
      data: { status: "FAILED", failedAt: new Date(), lockedAt: null, lastError: "Unresolved personalisation variable — not sent." },
    });
    return "failed";
  }

  const result = await provider.send({
    from: `${m.fromName.replace(/[<>"]/g, "")} <${m.fromEmail}>`,
    to: m.toEmail,
    subject: m.subject,
    html,
    replyTo: m.replyTo,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    idempotencyKey: m.idempotencyKey,
    tags: {
      message_id: m.id,
      ...(m.campaignId ? { campaign_id: m.campaignId } : {}),
      ...(m.automationId ? { automation_id: m.automationId } : {}),
    },
  });

  if (result.ok) {
    await prisma.emailMessageLog.update({
      where: { id },
      data: { status: "SENT", sentAt: new Date(), providerMessageId: result.providerMessageId, lockedAt: null, lastError: null, nextAttemptAt: null },
    });
    return "sent";
  }

  const retryAt = result.transient ? nextRetryAt(m.attempts, new Date(), maxAttempts) : null;
  if (retryAt) {
    await prisma.emailMessageLog.update({ where: { id }, data: { status: "QUEUED", nextAttemptAt: retryAt, lockedAt: null, lastError: result.error } });
    return "retried";
  }
  await prisma.emailMessageLog.update({ where: { id }, data: { status: "FAILED", failedAt: new Date(), lockedAt: null, lastError: result.error } });
  return "failed";
}

/**
 * Drains the queue for up to `budgetMs`, throttled to the configured
 * provider rate. Returns early (without touching anything) if no provider
 * is configured — messages stay QUEUED rather than being marked sent/failed.
 */
export async function processEmailQueue(opts: { budgetMs?: number; provider?: EmailProvider } = {}): Promise<QueueRunResult> {
  const provider = opts.provider ?? getEmailProvider();
  const result: QueueRunResult = { claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0 };
  if (!provider.isConfigured()) return { ...result, skipped: "Email provider not configured" };
  const settings = await getCommunicationSettings();
  const interval = sendIntervalMs(settings.sendRatePerSecond);
  const deadline = Date.now() + (opts.budgetMs ?? 45_000);

  await releaseStaleLocks(settings.maxAttempts);

  while (Date.now() < deadline) {
    const ids = await claimBatch(BATCH);
    if (!ids.length) break;
    result.claimed += ids.length;
    for (let i = 0; i < ids.length; i += 1) {
      if (Date.now() >= deadline) {
        // Out of time: hand the rest back untouched (attempt not counted).
        await prisma.emailMessageLog.updateMany({
          where: { id: { in: ids.slice(i) }, status: "SENDING" },
          data: { status: "QUEUED", lockedAt: null, attempts: { decrement: 1 } },
        });
        break;
      }
      const started = Date.now();
      try {
        const outcome = await sendOne(ids[i], provider, settings.maxAttempts);
        result[outcome === "sent" ? "sent" : outcome === "retried" ? "retried" : outcome === "failed" ? "failed" : "cancelled"] += 1;
      } catch (error) {
        console.error("[communication] send crashed", ids[i], error);
        await prisma.emailMessageLog
          .update({ where: { id: ids[i] }, data: { status: "QUEUED", lockedAt: null, nextAttemptAt: new Date(Date.now() + 60_000), lastError: "Internal error while sending" } })
          .catch(() => undefined);
        result.retried += 1;
      }
      const wait = interval - (Date.now() - started);
      if (wait > 0) await sleep(wait);
    }
  }
  return result;
}
