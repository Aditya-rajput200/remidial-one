/**
 * WhatsApp Business Cloud API payload builders. Pure + client-safe (the
 * template editor's preview uses `renderWhatsAppPreview`).
 *
 * Templates use Meta's NAMED parameter format, so our {{lead_name}} syntax
 * maps 1:1 onto Meta's {{lead_name}} — no positional {{1}} bookkeeping.
 * Fallback syntax ({{x|y}}) isn't supported by Meta, so it's rejected for
 * WhatsApp templates.
 */
import { extractVariables, renderVariables, type VariableValues } from "@/lib/communication/variables";

export type WhatsAppButton = { type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER"; text: string; url?: string; phone?: string };

export type WhatsAppTemplateShape = {
  name: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  language: string;
  headerType: string;
  headerText?: string | null;
  headerMediaUrl?: string | null;
  body: string;
  footer?: string | null;
  buttons?: WhatsAppButton[] | null;
  variableExamples?: Record<string, string> | null;
};

export function whatsappVariables(t: Pick<WhatsAppTemplateShape, "headerText" | "body" | "buttons">): string[] {
  return extractVariables(t.headerText, t.body, ...(t.buttons ?? []).map((b) => b.url)).map((v) => v.name);
}

export function whatsappProblems(t: WhatsAppTemplateShape): string[] {
  const problems: string[] = [];
  const uses = extractVariables(t.headerText, t.body, ...(t.buttons ?? []).map((b) => b.url));
  if (uses.some((u) => u.hasFallback) || /\{\{[^}]*\|[^}]*\}\}/.test(`${t.headerText ?? ""}${t.body}`))
    problems.push("WhatsApp templates can't use fallbacks ({{name|fallback}}) — Meta needs a value for every variable.");
  if (/^\s*\{\{|\{\{[^}]+\}\}\s*$/.test(t.body.trim())) problems.push("Meta rejects a body that starts or ends with a variable — add text around it.");
  if (t.headerType === "TEXT" && !t.headerText?.trim()) problems.push("Add header text or set the header to None.");
  if (["IMAGE", "VIDEO", "DOCUMENT"].includes(t.headerType) && !t.headerMediaUrl?.trim()) problems.push("Add a sample media URL for the header.");
  if (t.headerText && extractVariables(t.headerText).length > 1) problems.push("A text header can have at most one variable.");
  const urlButtons = (t.buttons ?? []).filter((b) => b.type === "URL");
  const phoneButtons = (t.buttons ?? []).filter((b) => b.type === "PHONE_NUMBER");
  if (urlButtons.length > 2) problems.push("At most 2 website buttons.");
  if (phoneButtons.length > 1) problems.push("At most 1 call button.");
  for (const b of urlButtons) if (!b.url || !/^https:\/\//.test(b.url)) problems.push(`Button "${b.text}" needs an https:// URL.`);
  for (const b of phoneButtons) if (!b.phone || !/^\+?\d{8,15}$/.test(b.phone.replace(/[\s-]/g, ""))) problems.push(`Button "${b.text}" needs a phone number with country code.`);
  const examples = t.variableExamples ?? {};
  const missing = uses.map((u) => u.name).filter((n) => !examples[n]?.trim());
  if (missing.length) problems.push(`Add an example value for: ${missing.join(", ")} (Meta reviews templates with examples).`);
  return problems;
}

/** POST /{WABA_ID}/message_templates body. */
export function buildMetaTemplatePayload(t: WhatsAppTemplateShape) {
  const ex = t.variableExamples ?? {};
  const named = (text: string | null | undefined) =>
    extractVariables(text).map((v) => ({ param_name: v.name, example: ex[v.name] ?? "" }));
  const components: Record<string, unknown>[] = [];
  if (t.headerType === "TEXT" && t.headerText) {
    const p = named(t.headerText);
    components.push({ type: "HEADER", format: "TEXT", text: t.headerText, ...(p.length ? { example: { header_text_named_params: p } } : {}) });
  } else if (["IMAGE", "VIDEO", "DOCUMENT"].includes(t.headerType)) {
    components.push({ type: "HEADER", format: t.headerType, example: { header_handle: [t.headerMediaUrl ?? ""] } });
  }
  const bodyParams = named(t.body);
  components.push({ type: "BODY", text: t.body, ...(bodyParams.length ? { example: { body_text_named_params: bodyParams } } : {}) });
  if (t.footer?.trim()) components.push({ type: "FOOTER", text: t.footer.trim() });
  if (t.buttons?.length) {
    components.push({
      type: "BUTTONS",
      buttons: t.buttons.map((b) =>
        b.type === "URL"
          ? { type: "URL", text: b.text, url: b.url }
          : b.type === "PHONE_NUMBER"
            ? { type: "PHONE_NUMBER", text: b.text, phone_number: b.phone?.replace(/[\s-]/g, "") }
            : { type: "QUICK_REPLY", text: b.text },
      ),
    });
  }
  return { name: t.name, language: t.language, category: t.category, parameter_format: "NAMED", components };
}

/** Normalises an Indian-default phone to E.164 digits (no +). Null if hopeless. */
export function normalizeWhatsAppNumber(phone: string | null | undefined, defaultCountry = "91"): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) return `${defaultCountry}${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/** POST /{PHONE_NUMBER_ID}/messages body for an approved template. */
export function buildTemplateMessage(t: WhatsAppTemplateShape, to: string, values: VariableValues): { payload: Record<string, unknown>; missing: string[] } {
  const missing = new Set<string>();
  const param = (name: string) => {
    const v = values[name];
    const text = v == null ? "" : String(v).trim();
    if (!text) missing.add(name);
    return { type: "text", parameter_name: name, text };
  };
  const components: Record<string, unknown>[] = [];
  const headerVars = t.headerType === "TEXT" ? extractVariables(t.headerText).map((v) => v.name) : [];
  if (headerVars.length) components.push({ type: "header", parameters: headerVars.map(param) });
  if (["IMAGE", "VIDEO", "DOCUMENT"].includes(t.headerType) && t.headerMediaUrl) {
    const kind = t.headerType.toLowerCase();
    components.push({ type: "header", parameters: [{ type: kind, [kind]: { link: t.headerMediaUrl } }] });
  }
  const bodyVars = extractVariables(t.body).map((v) => v.name);
  if (bodyVars.length) components.push({ type: "body", parameters: bodyVars.map(param) });
  (t.buttons ?? []).forEach((b, index) => {
    if (b.type !== "URL") return;
    const vars = extractVariables(b.url).map((v) => v.name);
    if (vars.length) components.push({ type: "button", sub_type: "url", index: String(index), parameters: vars.map((n) => ({ type: "text", text: param(n).text })) });
  });
  return {
    payload: {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: { name: t.name, language: { code: t.language }, ...(components.length ? { components } : {}) },
    },
    missing: [...missing],
  };
}

/** Text preview of a WhatsApp template with example/contact values. */
export function renderWhatsAppPreview(t: Pick<WhatsAppTemplateShape, "headerText" | "body" | "footer">, values: VariableValues) {
  return {
    header: t.headerText ? renderVariables(t.headerText, values).text : "",
    body: renderVariables(t.body, values).text,
    footer: t.footer ?? "",
  };
}

/** Plain-text draft for the manual WhatsApp flow, including the template CTA. */
export function renderWhatsAppManualMessage(t: Pick<WhatsAppTemplateShape, "headerText" | "body" | "footer" | "buttons">, values: VariableValues) {
  const parts: string[] = [];
  const missing = new Set<string>();
  const render = (value: string | null | undefined) => {
    const result = value ? renderVariables(value, values) : { text: "", missing: [] };
    result.missing.forEach((name) => missing.add(name));
    return result.text;
  };
  if (t.headerText?.trim()) parts.push(render(t.headerText));
  if (t.body?.trim()) parts.push(render(t.body));
  if (t.footer?.trim()) parts.push(render(t.footer));
  for (const button of t.buttons ?? []) {
    if (button.type === "URL" && button.url) parts.push(`${button.text}: ${render(button.url)}`);
    else if (button.type === "PHONE_NUMBER" && button.phone) parts.push(`${button.text}: ${button.phone}`);
    else if (button.type === "QUICK_REPLY") parts.push(button.text);
  }
  return { message: parts.filter(Boolean).join("\n\n"), missing: [...missing] };
}
