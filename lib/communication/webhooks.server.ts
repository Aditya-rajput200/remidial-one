import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import { suppressEmail } from "@/lib/communication/suppression.server";

/**
 * Applies one verified provider event (Resend webhook) to the send ledger.
 * Only these events move a message past SENT — opens/clicks/deliveries are
 * never inferred. Duplicate deliveries are dropped by the unique
 * providerEventId on CampaignEvent.
 */
export type ProviderEvent = {
  providerEventId: string;
  type: string;
  createdAt: string;
  data: {
    email_id?: string;
    to?: string[] | string;
    bounce?: { type?: string; subType?: string; message?: string };
    click?: { link?: string };
    failed?: { reason?: string };
    tags?: Record<string, string> | { name: string; value: string }[];
  };
};

function tagValue(tags: ProviderEvent["data"]["tags"], name: string): string | undefined {
  if (!tags) return undefined;
  if (Array.isArray(tags)) return tags.find((t) => t.name === name)?.value;
  return tags[name];
}

export async function applyProviderEvent(evt: ProviderEvent): Promise<"applied" | "duplicate" | "ignored"> {
  if (!evt.type.startsWith("email.")) return "ignored";
  const providerId = evt.data.email_id;
  const occurredAt = new Date(evt.createdAt || Date.now());
  const messageIdTag = tagValue(evt.data.tags, "message_id");

  const message = providerId
    ? ((await prisma.emailMessageLog.findUnique({ where: { providerMessageId: providerId } })) ??
      (messageIdTag ? await prisma.emailMessageLog.findUnique({ where: { id: messageIdTag } }) : null))
    : messageIdTag
      ? await prisma.emailMessageLog.findUnique({ where: { id: messageIdTag } })
      : null;

  const toEmail = (Array.isArray(evt.data.to) ? evt.data.to[0] : evt.data.to)?.toLowerCase() ?? message?.toEmail ?? null;

  try {
    await prisma.campaignEvent.create({
      data: {
        providerEventId: evt.providerEventId,
        type: evt.type,
        messageId: message?.id ?? null,
        campaignId: message?.campaignId ?? null,
        automationId: message?.automationId ?? null,
        email: toEmail,
        occurredAt,
        detail: (evt.data.bounce || evt.data.click || evt.data.failed
          ? { bounce: evt.data.bounce, click: evt.data.click ? { link: evt.data.click.link } : undefined, failed: evt.data.failed }
          : undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") return "duplicate";
    throw error;
  }

  if (!message) {
    // Not one of ours (e.g. a transactional email) — still honour bounces/complaints.
    if (toEmail && evt.type === "email.complained") await suppressEmail({ email: toEmail, scope: "ALL", reason: "COMPLAINT", source: "webhook" });
    if (toEmail && evt.type === "email.bounced" && (evt.data.bounce?.type ?? "").toLowerCase() === "permanent")
      await suppressEmail({ email: toEmail, scope: "ALL", reason: "HARD_BOUNCE", source: "webhook" });
    return "applied";
  }

  const id = message.id;
  // Provider events can arrive out of order; never downgrade a later state.
  const terminalBad = ["BOUNCED", "COMPLAINED"].includes(message.status);
  switch (evt.type) {
    case "email.sent":
      if (!message.sentAt) await prisma.emailMessageLog.update({ where: { id }, data: { sentAt: occurredAt, ...(message.status === "SENDING" || message.status === "QUEUED" ? { status: "SENT" } : {}) } });
      break;
    case "email.delivered":
      await prisma.emailMessageLog.update({
        where: { id },
        data: { deliveredAt: message.deliveredAt ?? occurredAt, ...(terminalBad ? {} : { status: "DELIVERED" }) },
      });
      break;
    case "email.opened":
      await prisma.emailMessageLog.update({ where: { id }, data: { openedAt: message.openedAt ?? occurredAt, openCount: { increment: 1 } } });
      break;
    case "email.clicked":
      await prisma.emailMessageLog.update({ where: { id }, data: { clickedAt: message.clickedAt ?? occurredAt, clickCount: { increment: 1 } } });
      break;
    case "email.bounced": {
      const permanent = (evt.data.bounce?.type ?? "").toLowerCase() === "permanent";
      await prisma.emailMessageLog.update({
        where: { id },
        data: { bouncedAt: message.bouncedAt ?? occurredAt, status: "BOUNCED", lastError: evt.data.bounce?.message?.slice(0, 500) ?? "Bounced" },
      });
      if (permanent) await suppressEmail({ email: message.toEmail, scope: "ALL", reason: "HARD_BOUNCE", source: "webhook", campaignId: message.campaignId, messageId: id });
      break;
    }
    case "email.complained":
      await prisma.emailMessageLog.update({ where: { id }, data: { complainedAt: message.complainedAt ?? occurredAt, status: "COMPLAINED" } });
      await suppressEmail({ email: message.toEmail, scope: "ALL", reason: "COMPLAINT", source: "webhook", campaignId: message.campaignId, messageId: id });
      break;
    case "email.failed":
      await prisma.emailMessageLog.update({
        where: { id },
        data: { status: "FAILED", failedAt: message.failedAt ?? occurredAt, lastError: evt.data.failed?.reason?.slice(0, 500) ?? "Provider reported failure" },
      });
      break;
    case "email.suppressed":
      await prisma.emailMessageLog.update({ where: { id }, data: { status: "FAILED", failedAt: occurredAt, lastError: "Suppressed by the provider (previous bounce/complaint)." } });
      await suppressEmail({ email: message.toEmail, scope: "ALL", reason: "HARD_BOUNCE", source: "webhook", messageId: id });
      break;
    default:
      break;
  }
  return "applied";
}
