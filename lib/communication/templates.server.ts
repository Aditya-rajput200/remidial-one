import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import { CommunicationError } from "@/lib/communication/errors";
import { sanitizeEmailHtml, isSafeUrl } from "@/lib/communication/emailLayout";
import { extractVariableNames, unknownVariables, variableDef } from "@/lib/communication/variables";
import { whatsappVariables } from "@/lib/communication/whatsappPayload";
import type { z } from "zod";
import type { emailTemplateSchema, whatsappTemplateSchema } from "@/lib/communication/validation";

type EmailInput = z.infer<typeof emailTemplateSchema>;
type WhatsAppInput = z.infer<typeof whatsappTemplateSchema>;

/** Normalises + validates email template input; returns Prisma data. */
export function emailTemplateData(input: EmailInput) {
  const texts = [input.subject, input.previewText, input.header, input.bodyHtml, input.footer, input.ctaLabel, input.ctaUrl];
  const unknown = unknownVariables(...texts);
  if (unknown.length) throw new CommunicationError(`Unknown variables: ${unknown.map((v) => `{{${v}}}`).join(", ")}. Pick variables from the list.`);
  if (input.ctaLabel?.trim() && !input.ctaUrl?.trim()) throw new CommunicationError("The CTA button needs a link.");
  if (input.ctaUrl?.trim() && !input.ctaUrl.trim().startsWith("{{") && !isSafeUrl(input.ctaUrl)) throw new CommunicationError("CTA link must start with https://, mailto: or tel:.");
  return {
    name: input.name.trim(),
    category: input.category.trim(),
    purpose: input.purpose,
    subject: input.subject.trim(),
    previewText: input.previewText?.trim() || null,
    header: input.header?.trim() || null,
    bodyHtml: sanitizeEmailHtml(input.bodyHtml),
    footer: input.footer?.trim() || null,
    ctaLabel: input.ctaLabel?.trim() || null,
    ctaUrl: input.ctaUrl?.trim() || null,
    senderName: input.senderName?.trim() || null,
    replyTo: input.replyTo?.trim() || null,
    variables: extractVariableNames(...texts),
    ...(input.status ? { status: input.status } : {}),
  };
}

export function whatsappTemplateData(input: WhatsAppInput) {
  const buttons = (input.buttons ?? []).map((b) => ({ type: b.type, text: b.text, ...(b.url ? { url: b.url } : {}), ...(b.phone ? { phone: b.phone } : {}) }));
  const variables = whatsappVariables({ headerText: input.headerText, body: input.body, buttons });
  const unknown = variables.filter((v) => !variableDef(v));
  if (unknown.length) throw new CommunicationError(`Unknown variables: ${unknown.join(", ")}.`);
  const examples = Object.fromEntries(Object.entries(input.variableExamples ?? {}).filter(([k]) => variables.includes(k)));
  return {
    name: input.name,
    category: input.category,
    language: input.language,
    // There is no recipientType column — passing it made Prisma reject every
    // WhatsApp template save. Keep recipient targeting in the existing tag column so installations
    // don't need a schema migration just to classify a template.
    tag: input.recipientType || input.tag?.trim() || "LEADS",
    headerType: input.headerType,
    headerText: input.headerType === "TEXT" ? input.headerText?.trim() || null : null,
    headerMediaUrl: ["IMAGE", "VIDEO", "DOCUMENT"].includes(input.headerType) ? input.headerMediaUrl?.trim() || null : null,
    body: input.body,
    footer: input.footer?.trim() || null,
    buttons: buttons as Prisma.InputJsonValue,
    variables,
    variableExamples: examples as Prisma.InputJsonValue,
    ...(input.status ? { status: input.status } : {}),
  };
}

/** Unique "Copy of X" name for duplicates. */
export async function copyName(base: string, exists: (name: string) => Promise<boolean>, max = 120) {
  for (let i = 1; i < 50; i += 1) {
    const name = `${i === 1 ? "Copy of " : `Copy ${i} of `}${base}`.slice(0, max);
    if (!(await exists(name))) return name;
  }
  return `${base} ${Date.now()}`.slice(0, max);
}

export async function emailTemplateUsage(id: string) {
  const [campaigns, steps] = await Promise.all([
    prisma.emailCampaign.count({ where: { templateId: id, status: { in: ["SCHEDULED", "PROCESSING", "PAUSED"] } } }),
    prisma.automationStep.count({ where: { templateId: id, automation: { status: { in: ["ACTIVE", "PAUSED"] } } } }),
  ]);
  return { activeCampaigns: campaigns, automationSteps: steps };
}
