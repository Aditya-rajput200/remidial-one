import "server-only";
import { prisma } from "@/lib/db/prisma";
import { CommunicationError } from "@/lib/communication/errors";
import {
  buildMetaTemplatePayload,
  buildTemplateMessage,
  normalizeWhatsAppNumber,
  whatsappProblems,
  type WhatsAppButton,
  type WhatsAppTemplateShape,
} from "@/lib/communication/whatsappPayload";
import type { VariableValues } from "@/lib/communication/variables";

/**
 * Official WhatsApp Business Cloud API (graph.facebook.com). Credentials are
 * server-only env vars: WHATSAPP_ACCESS_TOKEN (system-user token),
 * WHATSAPP_BUSINESS_ACCOUNT_ID (WABA), WHATSAPP_PHONE_NUMBER_ID.
 */
function config() {
  return {
    token: process.env.WHATSAPP_ACCESS_TOKEN || "",
    wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    version: process.env.WHATSAPP_GRAPH_VERSION || "v21.0",
  };
}

export function whatsappConfigured() {
  const c = config();
  return { templates: Boolean(c.token && c.wabaId), messaging: Boolean(c.token && c.phoneNumberId) };
}

async function graph<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const c = config();
  if (!c.token) throw new CommunicationError("WhatsApp isn't configured (WHATSAPP_ACCESS_TOKEN).", 503);
  const res = await fetch(`https://graph.facebook.com/${c.version}/${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; error_user_msg?: string } } & T;
  if (!res.ok || json.error) {
    const msg = json.error?.error_user_msg || json.error?.message || `Meta API error (${res.status})`;
    throw new CommunicationError(`WhatsApp: ${msg}`, res.status >= 500 ? 502 : 400);
  }
  return json;
}

type Row = NonNullable<Awaited<ReturnType<typeof prisma.whatsAppTemplate.findUnique>>>;

export function toShape(t: Row): WhatsAppTemplateShape {
  return {
    name: t.name,
    category: t.category,
    language: t.language,
    headerType: t.headerType,
    headerText: t.headerText,
    headerMediaUrl: t.headerMediaUrl,
    body: t.body,
    footer: t.footer,
    buttons: (t.buttons as WhatsAppButton[] | null) ?? [],
    variableExamples: (t.variableExamples as Record<string, string> | null) ?? {},
  };
}

const META_STATUS: Record<string, "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED"> = {
  PENDING: "PENDING",
  IN_APPEAL: "PENDING",
  PENDING_DELETION: "DISABLED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  PAUSED: "PAUSED",
  DISABLED: "DISABLED",
  LIMIT_EXCEEDED: "PAUSED",
};

/** Submits (or re-submits an edited) template for Meta review. */
export async function submitWhatsAppTemplate(id: string) {
  const t = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!t) throw new CommunicationError("Template not found.", 404);
  if (!whatsappConfigured().templates) throw new CommunicationError("WhatsApp isn't configured (WHATSAPP_ACCESS_TOKEN + WHATSAPP_BUSINESS_ACCOUNT_ID).", 503);
  const shape = toShape(t);
  const problems = whatsappProblems(shape);
  if (problems.length) throw new CommunicationError(problems[0], 400, problems);
  const payload = buildMetaTemplatePayload(shape);
  const res = t.metaTemplateId
    ? await graph<{ success?: boolean }>(t.metaTemplateId, { method: "POST", body: { category: payload.category, components: payload.components } }).then(() => ({
        id: t.metaTemplateId!,
        status: "PENDING",
      }))
    : await graph<{ id: string; status: string }>(`${config().wabaId}/message_templates`, { method: "POST", body: payload });
  return prisma.whatsAppTemplate.update({
    where: { id },
    data: { metaTemplateId: res.id, metaStatus: META_STATUS[res.status] ?? "PENDING", metaRejectionReason: null, submittedAt: new Date(), lastSyncedAt: new Date() },
  });
}

/** Pulls the latest approval status from Meta. */
export async function syncWhatsAppTemplate(id: string) {
  const t = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!t) throw new CommunicationError("Template not found.", 404);
  if (!t.metaTemplateId) throw new CommunicationError("This template hasn't been submitted to Meta yet.");
  const res = await graph<{ status: string; rejected_reason?: string }>(`${t.metaTemplateId}?fields=status,rejected_reason,category`);
  return prisma.whatsAppTemplate.update({
    where: { id },
    data: {
      metaStatus: META_STATUS[res.status] ?? "PENDING",
      metaRejectionReason: res.rejected_reason && res.rejected_reason !== "NONE" ? res.rejected_reason : null,
      lastSyncedAt: new Date(),
    },
  });
}

/**
 * Sends an approved, active template to one number. The only WhatsApp send
 * path: it refuses anything Meta hasn't approved, and any variable without
 * a value.
 */
export async function sendWhatsAppTemplate(id: string, phone: string, values: VariableValues) {
  const t = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!t) throw new CommunicationError("Template not found.", 404);
  if (t.status !== "ACTIVE") throw new CommunicationError("Activate the template before sending it.");
  if (t.metaStatus !== "APPROVED") throw new CommunicationError("Only Meta-approved templates can be sent.");
  if (!whatsappConfigured().messaging) throw new CommunicationError("WhatsApp sending isn't configured (WHATSAPP_PHONE_NUMBER_ID).", 503);
  const to = normalizeWhatsAppNumber(phone);
  if (!to) throw new CommunicationError("Enter a valid phone number with country code.");
  const { payload, missing } = buildTemplateMessage(toShape(t), to, values);
  if (missing.length) throw new CommunicationError(`Missing values for: ${missing.join(", ")}.`);
  const res = await graph<{ messages?: { id: string }[] }>(`${config().phoneNumberId}/messages`, { method: "POST", body: payload });
  const messageId = res.messages?.[0]?.id;
  if (!messageId) throw new CommunicationError("Meta did not confirm the message.", 502);
  return { messageId };
}
