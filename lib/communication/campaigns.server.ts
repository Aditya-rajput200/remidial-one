import "server-only";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { CommAudienceKey } from "@/lib/communication/constants";
import { resolveAudience, type AudienceConfig, type AudienceContact } from "@/lib/communication/audience.server";
import { renderEmail, renderedHasTokens, type EmailContent } from "@/lib/communication/emailLayout";
import { validateFilter } from "@/lib/communication/filters";
import { campaignIdempotencyKey, screenRecipients, summarizeScreening, type ScreenedRecipient } from "@/lib/communication/recipients";
import { getCommunicationSettings, globalVariables, type CommunicationSettings } from "@/lib/communication/settings.server";
import { loadConsent, loadSuppressions } from "@/lib/communication/suppression.server";
import { incompatibleVariables, unknownVariables } from "@/lib/communication/variables";
import { CommunicationError } from "@/lib/communication/errors";
import { getEmailProvider } from "@/lib/communication/provider/resend";

export type CampaignDraftShape = {
  audience: CommAudienceKey;
  audienceConfig: AudienceConfig;
  content: EmailContent;
  purpose: "MARKETING" | "SERVICE";
};

const contentTexts = (c: EmailContent) => [c.subject, c.previewText, c.header, c.bodyHtml, c.footer, c.ctaLabel, c.ctaUrl];

/** Problems that block saving/launching regardless of recipients. */
export function contentProblems(audience: CommAudienceKey, content: EmailContent, config?: AudienceConfig): string[] {
  const problems: string[] = [];
  const unknown = unknownVariables(...contentTexts(content));
  if (unknown.length) problems.push(`Unknown variables: ${unknown.map((v) => `{{${v}}}`).join(", ")}.`);
  const incompatible = incompatibleVariables(audience, ...contentTexts(content)).filter((v) => !unknown.includes(v));
  if (incompatible.length)
    problems.push(
      `This audience has no data for ${incompatible.map((v) => `{{${v}}}`).join(", ")}. Remove them or add a fallback like {{${incompatible[0]}|there}}.`,
    );
  if (config?.mode === "FILTERED") problems.push(...validateFilter(audience, config.filter));
  if (config?.mode === "SELECTED" && !config.selectedIds?.length) problems.push("Select at least one recipient.");
  return problems;
}

export type ScreenedAudience = {
  settings: CommunicationSettings;
  screened: ScreenedRecipient<AudienceContact>[];
  summary: ReturnType<typeof summarizeScreening>;
};

/** Resolve + screen an audience against suppression, consent and variables. */
export async function screenAudience(draft: CampaignDraftShape): Promise<ScreenedAudience> {
  const settings = await getCommunicationSettings();
  const globals = globalVariables(settings);
  const contacts = (await resolveAudience(draft.audience, draft.audienceConfig)).map((c) => ({ ...c, vars: { ...globals, ...c.vars } }));
  const emails = contacts.map((c) => c.email?.trim().toLowerCase()).filter((e): e is string => !!e);
  const [suppressions, consent] = await Promise.all([loadSuppressions(emails), loadConsent(emails)]);
  const screened = screenRecipients(contacts, {
    purpose: draft.purpose,
    suppressions,
    consent,
    consentMode: settings.consentMode,
    templateTexts: contentTexts(draft.content),
  });
  return { settings, screened, summary: summarizeScreening(screened) };
}

/** Review-step data: counts, exclusions, and a few fully personalised samples. */
export async function previewCampaign(draft: CampaignDraftShape) {
  const problems = contentProblems(draft.audience, draft.content, draft.audienceConfig);
  const { settings, screened, summary } = await screenAudience(draft);
  const samples = screened
    .filter((r) => r.included)
    .slice(0, 3)
    .map((r) => {
      const rendered = renderEmail(draft.content, r.contact.vars, { companyName: settings.companyName, companyAddress: settings.companyAddress, purpose: draft.purpose });
      return { name: r.contact.name, email: r.email, subject: rendered.subject, html: rendered.html };
    });
  const excludedSample = screened
    .filter((r) => !r.included)
    .slice(0, 100)
    .map((r) => ({ name: r.contact.name, email: r.email, reason: r.reason, missingVariables: r.missingVariables, subtitle: r.contact.subtitle }));
  return { problems, summary, samples, excludedSample, providerConfigured: getEmailProvider().isConfigured() };
}

function campaignDraft(c: { audience: CommAudienceKey; audienceConfig: unknown; content: unknown; purpose: "MARKETING" | "SERVICE" }): CampaignDraftShape {
  return {
    audience: c.audience,
    audienceConfig: c.audienceConfig as AudienceConfig,
    content: c.content as EmailContent,
    purpose: c.purpose,
  };
}

/** Pre-launch checks shared by "send now" and "schedule". */
export async function assertLaunchable(campaignId: string) {
  const c = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!c) throw new CommunicationError("Campaign not found.", 404);
  if (c.status !== "DRAFT" && c.status !== "SCHEDULED") throw new CommunicationError(`A ${c.status.toLowerCase()} campaign can't be launched again.`, 409);
  if (!c.fromEmail) throw new CommunicationError("Set a sender email (on your verified sending domain).");
  if (!getEmailProvider().isConfigured()) throw new CommunicationError("Email provider isn't configured (RESEND_API_KEY). Nothing was sent.", 503);
  const draft = campaignDraft(c);
  const problems = contentProblems(draft.audience, draft.content, draft.audienceConfig);
  if (problems.length) throw new CommunicationError(problems[0], 400, problems);
  return c;
}

const CHUNK = 500;

/**
 * Writes recipients + queued messages for a campaign that is PROCESSING but
 * not yet materialised (startedAt null). Safe to run twice: recipient rows
 * are unique per contact and message idempotency keys per address.
 */
export async function materializeCampaign(campaignId: string): Promise<{ included: number; excluded: number } | null> {
  const c = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!c || c.status !== "PROCESSING" || c.startedAt) return null;
  const draft = campaignDraft(c);
  const { settings, screened, summary } = await screenAudience(draft);

  type Row = { recipient: ScreenedRecipient<AudienceContact>; message?: Prisma.EmailMessageLogCreateManyInput };
  const rows: Row[] = screened.map((r) => {
    if (!r.included || !r.email) return { recipient: r };
    const rendered = renderEmail(draft.content, r.contact.vars, { companyName: settings.companyName, companyAddress: settings.companyAddress, purpose: c.purpose });
    if (rendered.missing.length || renderedHasTokens(rendered)) {
      // Never send an unresolved placeholder — demote to excluded.
      return { recipient: { ...r, included: false, reason: "MISSING_VARIABLES", missingVariables: rendered.missing } };
    }
    return {
      recipient: r,
      message: {
        id: randomUUID(),
        idempotencyKey: campaignIdempotencyKey(c.id, r.email),
        campaignId: c.id,
        templateId: c.templateId,
        audience: c.audience,
        contactType: r.contact.contactType,
        contactId: r.contact.contactId,
        purpose: c.purpose,
        toEmail: r.email,
        toName: r.contact.name,
        fromName: c.fromName,
        fromEmail: c.fromEmail,
        replyTo: c.replyTo,
        subject: rendered.subject,
        html: rendered.html,
        status: "QUEUED",
      },
    };
  });

  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const messages = chunk.map((r) => r.message).filter((m): m is Prisma.EmailMessageLogCreateManyInput => !!m);
    await prisma.$transaction(async (tx) => {
      if (messages.length) await tx.emailMessageLog.createMany({ data: messages, skipDuplicates: true });
      const existing = messages.length
        ? await tx.emailMessageLog.findMany({
            where: { idempotencyKey: { in: messages.map((m) => m.idempotencyKey) } },
            select: { id: true, idempotencyKey: true },
          })
        : [];
      const idByKey = new Map(existing.map((m) => [m.idempotencyKey, m.id]));
      await tx.campaignRecipient.createMany({
        skipDuplicates: true,
        data: chunk.map((r) => ({
          campaignId: c.id,
          contactType: r.recipient.contact.contactType,
          contactId: r.recipient.contact.contactId,
          email: r.recipient.email,
          name: r.recipient.contact.name,
          status: r.message ? "INCLUDED" : "EXCLUDED",
          exclusionReason: r.message ? null : r.recipient.reason,
          missingVariables: r.recipient.missingVariables,
          messageId: r.message ? (idByKey.get(r.message.idempotencyKey) ?? null) : null,
        })),
      });
    });
  }

  const included = rows.filter((r) => r.message).length;
  const excluded = rows.length - included;
  await prisma.emailCampaign.update({
    where: { id: c.id },
    data: {
      startedAt: new Date(),
      totalRecipients: summary.total,
      eligibleCount: included,
      excludedCount: excluded,
      // Nothing eligible: nothing to wait for.
      ...(included === 0 ? { status: "COMPLETED", completedAt: new Date(), failureReason: "No eligible recipients after exclusions." } : {}),
    },
  });
  return { included, excluded };
}

/** SCHEDULED campaigns whose time has come → PROCESSING (claimed atomically). */
export async function promoteDueCampaigns(now = new Date()): Promise<string[]> {
  const due = await prisma.emailCampaign.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: now } },
    select: { id: true },
    take: 20,
  });
  const promoted: string[] = [];
  for (const { id } of due) {
    const claimed = await prisma.emailCampaign.updateMany({ where: { id, status: "SCHEDULED" }, data: { status: "PROCESSING" } });
    if (claimed.count === 1) promoted.push(id);
  }
  return promoted;
}

export async function materializePending(): Promise<number> {
  const pending = await prisma.emailCampaign.findMany({ where: { status: "PROCESSING", startedAt: null }, select: { id: true }, take: 10 });
  let n = 0;
  for (const { id } of pending) {
    try {
      if (await materializeCampaign(id)) n += 1;
    } catch (error) {
      console.error("[communication] materialize failed", id, error);
      await prisma.emailCampaign.update({
        where: { id },
        data: { status: "FAILED", failureReason: `Could not build the recipient list: ${error instanceof Error ? error.message.slice(0, 300) : "unknown error"}` },
      });
    }
  }
  return n;
}

/** PROCESSING campaigns with nothing left in flight → COMPLETED / FAILED. */
export async function finalizeCampaigns(): Promise<void> {
  const open = await prisma.emailCampaign.findMany({ where: { status: "PROCESSING", startedAt: { not: null } }, select: { id: true } });
  for (const { id } of open) {
    const inFlight = await prisma.emailMessageLog.count({ where: { campaignId: id, status: { in: ["QUEUED", "SENDING"] } } });
    if (inFlight > 0) continue;
    const [accepted, failed] = await Promise.all([
      prisma.emailMessageLog.count({ where: { campaignId: id, sentAt: { not: null } } }),
      prisma.emailMessageLog.count({ where: { campaignId: id, status: "FAILED", sentAt: null } }),
    ]);
    const allFailed = accepted === 0 && failed > 0;
    await prisma.emailCampaign.updateMany({
      where: { id, status: "PROCESSING" },
      data: allFailed
        ? { status: "FAILED", completedAt: new Date(), failureReason: "The email provider rejected every message. See the failed messages for the reason." }
        : { status: "COMPLETED", completedAt: new Date() },
    });
  }
}

export type CampaignStats = {
  queued: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
  failed: number;
  cancelled: number;
  unsubscribed: number;
};

const EMPTY_STATS: CampaignStats = { queued: 0, sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0, complained: 0, failed: 0, cancelled: 0, unsubscribed: 0 };

/** Per-campaign counts straight from the send ledger (provider-confirmed timestamps only). */
export async function campaignStats(ids: string[]): Promise<Map<string, CampaignStats>> {
  const out = new Map<string, CampaignStats>();
  if (!ids.length) return out;
  const rows = await prisma.$queryRaw<
    { campaignId: string; queued: bigint; sent: bigint; delivered: bigint; opened: bigint; clicked: bigint; bounced: bigint; complained: bigint; failed: bigint; cancelled: bigint; unsubscribed: bigint }[]
  >`
    SELECT "campaignId",
      count(*) FILTER (WHERE status IN ('QUEUED','SENDING')) AS queued,
      count(*) FILTER (WHERE "sentAt" IS NOT NULL) AS sent,
      count(*) FILTER (WHERE "deliveredAt" IS NOT NULL) AS delivered,
      count(*) FILTER (WHERE "openedAt" IS NOT NULL) AS opened,
      count(*) FILTER (WHERE "clickedAt" IS NOT NULL) AS clicked,
      count(*) FILTER (WHERE "bouncedAt" IS NOT NULL) AS bounced,
      count(*) FILTER (WHERE "complainedAt" IS NOT NULL) AS complained,
      count(*) FILTER (WHERE status = 'FAILED') AS failed,
      count(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
      count(*) FILTER (WHERE "unsubscribedAt" IS NOT NULL) AS unsubscribed
    FROM "EmailMessageLog"
    WHERE "campaignId" IN (${Prisma.join(ids)})
    GROUP BY "campaignId"`;
  for (const r of rows) {
    out.set(r.campaignId, {
      queued: Number(r.queued),
      sent: Number(r.sent),
      delivered: Number(r.delivered),
      opened: Number(r.opened),
      clicked: Number(r.clicked),
      bounced: Number(r.bounced),
      complained: Number(r.complained),
      failed: Number(r.failed),
      cancelled: Number(r.cancelled),
      unsubscribed: Number(r.unsubscribed),
    });
  }
  for (const id of ids) if (!out.has(id)) out.set(id, { ...EMPTY_STATS });
  return out;
}

/** Sends one rendered test email directly (not logged as a campaign send). */
export async function sendTestEmail(input: { content: EmailContent; to: string; purpose: "MARKETING" | "SERVICE"; fromName?: string | null; fromEmail?: string | null; values: Record<string, string | null> }) {
  const settings = await getCommunicationSettings();
  const provider = getEmailProvider();
  if (!provider.isConfigured()) throw new CommunicationError("Email provider isn't configured (RESEND_API_KEY).", 503);
  const fromEmail = input.fromEmail || settings.defaultFromEmail;
  if (!fromEmail) throw new CommunicationError("Set a default sender email in Communication settings first.");
  const rendered = renderEmail(input.content, { ...globalVariables(settings), ...input.values }, {
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    purpose: input.purpose,
    unsubscribeUrl: "#test-email",
  });
  if (rendered.missing.length || renderedHasTokens(rendered)) {
    throw new CommunicationError(`Missing values for: ${rendered.missing.map((m) => `{{${m}}}`).join(", ") || "a variable"}.`);
  }
  const result = await provider.send({
    from: `${(input.fromName || input.content.senderName || settings.defaultFromName).replace(/[<>"]/g, "")} <${fromEmail}>`,
    to: input.to,
    subject: `[Test] ${rendered.subject}`,
    html: rendered.html,
    replyTo: input.content.replyTo || settings.defaultReplyTo || undefined,
    idempotencyKey: `test:${randomUUID()}`,
  });
  if (!result.ok) throw new CommunicationError(`The provider rejected the test email: ${result.error}`, 502);
  return { providerMessageId: result.providerMessageId };
}
