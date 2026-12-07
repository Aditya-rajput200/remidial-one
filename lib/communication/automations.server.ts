import "server-only";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { CommAudienceKey } from "@/lib/communication/constants";
import { loadAudienceContacts, type RecipientRole } from "@/lib/communication/audience.server";
import { matchesFilter, type FilterGroup } from "@/lib/communication/filters";
import { followingKey } from "@/lib/communication/automationGraph";
import { renderEmail, renderedHasTokens, type EmailContent } from "@/lib/communication/emailLayout";
import { automationIdempotencyKey, screenRecipients } from "@/lib/communication/recipients";
import { getCommunicationSettings, globalVariables } from "@/lib/communication/settings.server";
import { loadConsent, loadSuppressions } from "@/lib/communication/suppression.server";

type TriggerConfig = { toStatus?: string | null; daysBefore?: number | null; recipientRole?: RecipientRole | null };
type TriggerEvent = { entityId: string; eventKey: string };

/** Re-scan a little behind the watermark so rows committed late aren't missed; the unique key absorbs the overlap. */
const SCAN_OVERLAP_MS = 5 * 60_000;
const MAX_EVENTS_PER_SCAN = 2000;

/**
 * Finds trigger events since `since` by reading the CRM tables — nothing in
 * the lead/student/teacher code paths had to change to emit events.
 */
export async function findTriggerEvents(audience: CommAudienceKey, trigger: string, cfg: TriggerConfig, since: Date, now: Date): Promise<TriggerEvent[]> {
  const take = MAX_EVENTS_PER_SCAN;
  const window = { gt: since, lte: now };
  const toStatus = cfg.toStatus || null;

  if (audience === "LEADS") {
    if (trigger === "CONTACT_CREATED") {
      const rows = await prisma.counsellingRequest.findMany({ where: { createdAt: window, archivedAt: null }, select: { id: true }, take });
      return rows.map((r) => ({ entityId: r.id, eventKey: "created" }));
    }
    if (trigger === "STATUS_CHANGED") {
      const rows = await prisma.leadStageEvent.findMany({
        where: { createdAt: window, ...(toStatus ? { toStage: toStatus as never } : {}) },
        select: { id: true, requestId: true },
        take,
      });
      return rows.map((r) => ({ entityId: r.requestId, eventKey: `stage:${r.id}` }));
    }
    if (trigger === "DEMO_BOOKED") {
      const rows = await prisma.demoClass.findMany({ where: { createdAt: window }, select: { id: true, leadId: true }, take });
      return rows.map((r) => ({ entityId: r.leadId, eventKey: `demo:${r.id}` }));
    }
  }

  if (audience === "STUDENTS") {
    if (trigger === "CONTACT_CREATED" || trigger === "STUDENT_ENROLLED") {
      const rows = await prisma.studentProfile.findMany({ where: { onboardedAt: window }, select: { id: true }, take });
      return rows.map((r) => ({ entityId: r.id, eventKey: "enrolled" }));
    }
    if (trigger === "PAYMENT_PENDING") {
      const rows = await prisma.studentPackage.findMany({
        where: { status: "AWAITING_PAYMENT", updatedAt: window },
        select: { id: true, studentId: true },
        take,
      });
      return rows.map((r) => ({ entityId: r.studentId, eventKey: `payment:${r.id}` }));
    }
    if (trigger === "PACKAGE_RENEWAL_APPROACHING") {
      const days = cfg.daysBefore ?? 7;
      const rows = await prisma.studentPackage.findMany({
        where: { status: "ACTIVE", validUntil: { gt: now, lte: new Date(now.getTime() + days * 86_400_000) } },
        select: { id: true, studentId: true, validUntil: true },
        take,
      });
      return rows.map((r) => ({ entityId: r.studentId, eventKey: `renewal:${r.id}:${r.validUntil!.toISOString().slice(0, 10)}` }));
    }
  }

  if (audience === "TEACHERS") {
    if (trigger === "CONTACT_CREATED" || trigger === "TEACHER_REGISTERED") {
      const [leads, applicants] = await Promise.all([
        prisma.teacherLead.findMany({ where: { createdAt: window, mentorProfileId: null }, select: { id: true }, take }),
        // Applicants that came from a teacher lead already fired as that lead.
        prisma.mentorProfile.findMany({ where: { createdAt: window, onboardedAt: null, lead: { is: null } }, select: { id: true }, take }),
      ]);
      return [...leads, ...applicants].map((r) => ({ entityId: r.id, eventKey: "registered" }));
    }
    if (trigger === "STATUS_CHANGED") {
      const [leads, applicants] = await Promise.all([
        prisma.teacherLead.findMany({
          where: { updatedAt: window, mentorProfileId: null, ...(toStatus ? { status: toStatus as never } : {}) },
          select: { id: true, status: true },
          take,
        }),
        prisma.mentorProfile.findMany({
          where: { updatedAt: window, onboardedAt: null, ...(toStatus ? { status: toStatus as never } : {}) },
          select: { id: true, status: true },
          take,
        }),
      ]);
      // Keyed by the status reached: each status fires once per teacher.
      return [...leads, ...applicants].map((r) => ({ entityId: r.id, eventKey: `status:${r.status}` }));
    }
  }

  if (audience === "ONBOARDED_TEACHERS" && (trigger === "CONTACT_CREATED" || trigger === "TEACHER_ONBOARDED")) {
    const rows = await prisma.mentorProfile.findMany({ where: { onboardedAt: window }, select: { id: true }, take });
    return rows.map((r) => ({ entityId: r.id, eventKey: "onboarded" }));
  }
  return [];
}

/** Starts executions for new trigger events of every ACTIVE automation. */
export async function scanAutomationTriggers(now = new Date()): Promise<{ automations: number; started: number }> {
  const automations = await prisma.emailAutomation.findMany({ where: { status: "ACTIVE" } });
  let started = 0;
  for (const a of automations) {
    try {
      const cfg = (a.triggerConfig ?? {}) as TriggerConfig;
      const watermark = a.cursorAt ?? a.activatedAt ?? now;
      const since = new Date(Math.max(watermark.getTime() - SCAN_OVERLAP_MS, (a.activatedAt ?? watermark).getTime()));
      const events = await findTriggerEvents(a.audience, a.trigger, cfg, since, now);
      if (events.length && a.entryStepKey) {
        const entityIds = [...new Set(events.map((e) => e.entityId))];
        const contacts = await loadAudienceContacts(a.audience, { entityIds, recipientRole: "STUDENT", now });
        const byEntity = new Map(contacts.map((c) => [c.entityId, c]));
        const entry = a.entryFilter as FilterGroup | null;
        const rows = events
          .filter((e) => {
            const c = byEntity.get(e.entityId);
            return c && matchesFilter(c.fields, entry, now);
          })
          .map((e) => {
            const c = byEntity.get(e.entityId)!;
            return {
              id: randomUUID(),
              automationId: a.id,
              contactType: c.contactType,
              contactId: e.entityId,
              email: c.email?.toLowerCase() ?? null,
              eventKey: e.eventKey,
              status: "RUNNING" as const,
              currentStepKey: a.entryStepKey,
              nextRunAt: now,
              log: [{ at: now.toISOString(), type: "TRIGGER", outcome: "entered", detail: e.eventKey }] as Prisma.InputJsonValue,
            };
          });
        if (rows.length) {
          const res = await prisma.automationExecution.createMany({ data: rows, skipDuplicates: true });
          started += res.count;
        }
      }
      await prisma.emailAutomation.update({ where: { id: a.id }, data: { cursorAt: now } });
    } catch (error) {
      console.error("[communication] trigger scan failed", a.id, error);
    }
  }
  return { automations: automations.length, started };
}

type LogEntry = { at: string; stepKey?: string; type: string; outcome: string; detail?: string };

async function claimExecutions(limit: number): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE "AutomationExecution" x SET "lockedAt" = now()
    WHERE x.id IN (
      SELECT e.id FROM "AutomationExecution" e
      JOIN "EmailAutomation" a ON a.id = e."automationId"
      WHERE e.status IN ('RUNNING', 'WAITING')
        AND e."nextRunAt" <= now()
        AND a.status = 'ACTIVE'
        AND (e."lockedAt" IS NULL OR e."lockedAt" < now() - interval '10 minutes')
      ORDER BY e."nextRunAt"
      LIMIT ${limit}
      FOR UPDATE OF e SKIP LOCKED
    )
    RETURNING x.id`;
  return rows.map((r) => r.id);
}

/** Advances one execution until it waits, ends, or hits the step cap. */
export async function advanceExecution(executionId: string, now = new Date()): Promise<void> {
  const exec = await prisma.automationExecution.findUnique({
    where: { id: executionId },
    include: { automation: { include: { steps: { include: { template: true } } } } },
  });
  if (!exec || (exec.status !== "RUNNING" && exec.status !== "WAITING")) return;
  const a = exec.automation;
  const steps = new Map(a.steps.map((s) => [s.key, s]));
  const settings = await getCommunicationSettings();
  const cfg = (a.triggerConfig ?? {}) as TriggerConfig;
  const log: LogEntry[] = Array.isArray(exec.log) ? (exec.log as LogEntry[]) : [];
  const push = (e: Omit<LogEntry, "at">) => log.push({ at: new Date().toISOString(), ...e });

  let key: string | null = exec.currentStepKey;
  let status: "RUNNING" | "WAITING" | "COMPLETED" | "FAILED" = "RUNNING";
  let nextRunAt: Date | null = now;
  let lastError: string | null = null;

  for (let guard = 0; guard < 25; guard += 1) {
    const step = key ? steps.get(key) : undefined;
    if (!step) {
      status = "COMPLETED";
      nextRunAt = null;
      push({ type: "END", outcome: key ? "step removed — finished" : "finished" });
      break;
    }

    if (step.type === "WAIT") {
      const minutes = step.waitMinutes ?? 0;
      key = step.nextKey;
      nextRunAt = new Date(now.getTime() + minutes * 60_000);
      status = key ? "WAITING" : "COMPLETED";
      push({ stepKey: step.key, type: "WAIT", outcome: key ? `waiting until ${nextRunAt.toISOString()}` : "last step was a wait — finished" });
      if (!key) nextRunAt = null;
      break;
    }

    // Contact data is re-read live for every action/condition.
    const contacts = await loadAudienceContacts(a.audience, { entityIds: [exec.contactId], recipientRole: cfg.recipientRole ?? "STUDENT", now });
    if (!contacts.length) {
      status = "COMPLETED";
      nextRunAt = null;
      push({ stepKey: step.key, type: step.type, outcome: "contact no longer in this audience — stopped" });
      break;
    }

    if (step.type === "CONDITION") {
      const result = matchesFilter(contacts[0].fields, step.condition as FilterGroup | null, now);
      push({ stepKey: step.key, type: "CONDITION", outcome: result ? "matched → yes branch" : "not matched → no branch" });
      key = followingKey(step, result);
      continue;
    }

    // SEND_EMAIL
    const t = step.template;
    if (!t || t.status !== "ACTIVE") {
      push({ stepKey: step.key, type: "SEND_EMAIL", outcome: "skipped — template missing or inactive" });
      key = step.nextKey;
      continue;
    }
    const fromEmail = settings.defaultFromEmail;
    if (!fromEmail) {
      status = "FAILED";
      lastError = "No default sender email configured in Communication settings.";
      push({ stepKey: step.key, type: "SEND_EMAIL", outcome: "failed", detail: lastError });
      break;
    }
    const content: EmailContent = {
      subject: t.subject,
      previewText: t.previewText,
      header: t.header,
      bodyHtml: t.bodyHtml,
      footer: t.footer,
      ctaLabel: t.ctaLabel,
      ctaUrl: t.ctaUrl,
    };
    const globals = globalVariables(settings);
    const withGlobals = contacts.map((c) => ({ ...c, vars: { ...globals, ...c.vars } }));
    const emails = withGlobals.map((c) => c.email?.toLowerCase()).filter((e): e is string => !!e);
    const [suppressions, consent] = await Promise.all([loadSuppressions(emails), loadConsent(emails)]);
    const purpose = a.purpose;
    const screened = screenRecipients(withGlobals, {
      purpose,
      suppressions,
      consent,
      consentMode: settings.consentMode,
      templateTexts: [content.subject, content.previewText, content.header, content.bodyHtml, content.footer, content.ctaLabel, content.ctaUrl],
    });
    const messages: Prisma.EmailMessageLogCreateManyInput[] = [];
    const skipped: string[] = [];
    for (const r of screened) {
      if (!r.included || !r.email) {
        skipped.push(`${r.email ?? r.contact.name}: ${r.reason}${r.missingVariables.length ? ` (${r.missingVariables.join(", ")})` : ""}`);
        continue;
      }
      const rendered = renderEmail(content, r.contact.vars, { companyName: settings.companyName, companyAddress: settings.companyAddress, purpose });
      if (rendered.missing.length || renderedHasTokens(rendered)) {
        skipped.push(`${r.email}: MISSING_VARIABLES`);
        continue;
      }
      messages.push({
        id: randomUUID(),
        idempotencyKey: `${automationIdempotencyKey(exec.id, step.key)}:${r.email}`,
        automationId: a.id,
        automationExecutionId: exec.id,
        automationStepKey: step.key,
        templateId: t.id,
        audience: a.audience,
        contactType: r.contact.contactType,
        contactId: r.contact.contactId,
        purpose,
        toEmail: r.email,
        toName: r.contact.name,
        fromName: a.fromName || t.senderName || settings.defaultFromName,
        fromEmail,
        replyTo: a.replyTo || t.replyTo || settings.defaultReplyTo || null,
        subject: rendered.subject,
        html: rendered.html,
        status: "QUEUED",
      });
    }
    const created = messages.length ? (await prisma.emailMessageLog.createMany({ data: messages, skipDuplicates: true })).count : 0;
    push({
      stepKey: step.key,
      type: "SEND_EMAIL",
      outcome: created ? `queued ${created} email${created === 1 ? "" : "s"} ("${t.name}")` : messages.length ? "already queued earlier — not sent twice" : "no eligible recipient",
      detail: skipped.length ? `skipped: ${skipped.join("; ")}`.slice(0, 500) : undefined,
    });
    key = step.nextKey;
  }

  if (status === "RUNNING") {
    // Step cap hit without waiting: continue on the next run.
    nextRunAt = new Date(now.getTime() + 60_000);
  }
  await prisma.automationExecution.update({
    where: { id: exec.id },
    data: {
      status,
      currentStepKey: key,
      nextRunAt,
      lockedAt: null,
      lastError,
      log: log.slice(-60) as Prisma.InputJsonValue,
      ...(status === "COMPLETED" || status === "FAILED" ? { completedAt: new Date() } : {}),
    },
  });
}

export async function runDueExecutions(budgetMs = 20_000): Promise<number> {
  const deadline = Date.now() + budgetMs;
  let done = 0;
  while (Date.now() < deadline) {
    const ids = await claimExecutions(50);
    if (!ids.length) break;
    for (const id of ids) {
      try {
        await advanceExecution(id);
      } catch (error) {
        console.error("[communication] execution failed", id, error);
        await prisma.automationExecution
          .update({
            where: { id },
            data: { lockedAt: null, lastError: error instanceof Error ? error.message.slice(0, 500) : "error", nextRunAt: new Date(Date.now() + 10 * 60_000) },
          })
          .catch(() => undefined);
      }
      done += 1;
    }
  }
  return done;
}
