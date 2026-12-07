/**
 * Email template → final HTML. Client-safe and pure, so the builder's
 * desktop/mobile preview renders with exactly the code that sends.
 *
 * Layout is table-based (Outlook-safe), 600px max, fluid below that, in the
 * same black band + #C4EE40 lime look as lib/email/templates.ts.
 */
import { renderVariables, hasUnresolvedTokens, type VariableValues } from "@/lib/communication/variables";

export type EmailContent = {
  subject: string;
  previewText?: string | null;
  header?: string | null;
  bodyHtml: string;
  footer?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  senderName?: string | null;
  replyTo?: string | null;
};

export const UNSUBSCRIBE_PLACEHOLDER = "%%UNSUBSCRIBE_URL%%";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Emit non-ASCII text as HTML numeric entities for consistent email-client decoding. */
function encodeUnicodeEntities(value: string): string {
  return Array.from(value, (character) => {
    const codePoint = character.codePointAt(0)!;
    return codePoint > 0x7f ? `&#${codePoint};` : character;
  }).join("");
}

/**
 * Strips what must never be in an email body: scripts, embeds, forms, event
 * handler attributes and javascript:/vbscript:/data: (non-image) URLs.
 * The editor is admin-only and previews render in a sandboxed iframe — this
 * is defence in depth, not the only line.
 */
export function sanitizeEmailHtml(input: string): string {
  let html = input ?? "";
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|frame|frameset|svg|math)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  html = html.replace(/<\s*\/?\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|frame|frameset|svg|math)\b[^>]*>/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/\s+(href|src)\s*=\s*("|')\s*(javascript|vbscript):[^"']*\2/gi, ' $1="#"');
  html = html.replace(/\s+(href|src)\s*=\s*(javascript|vbscript):[^\s>]*/gi, ' $1="#"');
  html = html.replace(/\s+href\s*=\s*("|')\s*data:[^"']*\1/gi, ' href="#"');
  html = html.replace(/\s+src\s*=\s*("|')\s*data:(?!image\/(png|jpe?g|gif|webp))[^"']*\1/gi, ' src=""');
  html = html.replace(/expression\s*\(/gi, "");
  return html.trim();
}

/** Only http(s)/mailto/tel links (or a variable that resolves to one) go into a CTA. */
export function isSafeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:|tel:)/i.test(url.trim());
}

/** Basic inline styling for editor-produced elements, so they look right in clients that ignore <style>. */
function inlineBodyStyles(html: string): string {
  return html
    .replace(/<p(\s|>)/gi, '<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1F2937;"$1')
    .replace(/<h1(\s|>)/gi, '<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#14161A;"$1')
    .replace(/<h2(\s|>)/gi, '<h2 style="margin:18px 0 10px;font-size:20px;line-height:1.3;color:#14161A;"$1')
    .replace(/<h3(\s|>)/gi, '<h3 style="margin:16px 0 8px;font-size:17px;line-height:1.3;color:#14161A;"$1')
    .replace(/<(ul|ol)(\s|>)/gi, '<$1 style="margin:0 0 14px;padding-left:22px;font-size:15px;line-height:1.6;color:#1F2937;"$2')
    .replace(/<img(\s)/gi, '<img style="max-width:100%;height:auto;border:0;"$1')
    .replace(/<table(\s|>)/gi, '<table role="presentation" style="border-collapse:collapse;width:100%;margin:0 0 14px;font-size:14px;"$1')
    .replace(/<(td|th)(\s|>)/gi, '<$1 style="border:1px solid #E5E7EB;padding:8px;text-align:left;vertical-align:top;"$2')
    .replace(/<a(\s)(?![^>]*data-cta)/gi, '<a style="color:#248900;text-decoration:underline;"$1');
}

export function ctaButtonHtml(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;"><tr><td style="border-radius:999px;background:#C4EE40;"><a data-cta href="${escapeHtml(
    href,
  )}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:700;color:#14161A;text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a></td></tr></table>`;
}

export type RenderedEmail = { subject: string; html: string; previewText: string; missing: string[] };

export type RenderOptions = {
  companyName: string;
  /** Postal address / registered office line, shown in the footer. */
  companyAddress?: string | null;
  /** Unsubscribe URL; defaults to a placeholder the queue swaps per recipient. */
  unsubscribeUrl?: string;
  /** SERVICE mail still gets a preferences link, but worded differently. */
  purpose?: "MARKETING" | "SERVICE";
};

/**
 * Renders subject + full HTML for one recipient. `missing` lists variables
 * with no value and no fallback — callers must not send when it's non-empty.
 */
export function renderEmail(content: EmailContent, values: VariableValues, opts: RenderOptions): RenderedEmail {
  const missing = new Set<string>();
  const plain = (t: string | null | undefined) => {
    if (!t) return "";
    const r = renderVariables(t, values);
    r.missing.forEach((m) => missing.add(m));
    return r.text;
  };
  const html = (t: string | null | undefined) => {
    if (!t) return "";
    const r = renderVariables(t, values, { html: true });
    r.missing.forEach((m) => missing.add(m));
    return r.text;
  };

  const subject = plain(content.subject).replace(/\s+/g, " ").trim();
  const previewText = plain(content.previewText);
  const header = plain(content.header);
  const body = inlineBodyStyles(sanitizeEmailHtml(html(content.bodyHtml)));
  const footer = plain(content.footer);
  const ctaLabel = plain(content.ctaLabel);
  const ctaUrl = plain(content.ctaUrl).trim();
  const cta = ctaLabel && ctaUrl && isSafeUrl(ctaUrl) ? ctaButtonHtml(ctaLabel, ctaUrl) : "";

  const unsubscribeUrl = opts.unsubscribeUrl ?? UNSUBSCRIBE_PLACEHOLDER;
  const unsubLine =
    opts.purpose === "SERVICE"
      ? `Manage your email preferences: <a href="${escapeHtml(unsubscribeUrl)}" style="color:#6B7280;text-decoration:underline;">unsubscribe</a>.`
      : `You're receiving this because you're in touch with ${escapeHtml(opts.companyName)}. <a href="${escapeHtml(
          unsubscribeUrl,
        )}" style="color:#6B7280;text-decoration:underline;">Unsubscribe</a> from these emails.`;

  // Preheader padding stops clients pulling body text into the inbox preview.
  const preheader = previewText
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#F5F6F2;opacity:0;">${escapeHtml(
        previewText,
      )}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>`
    : "";

  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
<style>
  @media only screen and (max-width: 620px) {
    .ro-container { width: 100% !important; border-radius: 0 !important; }
    .ro-pad { padding-left: 20px !important; padding-right: 20px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F6F2;font-family:Arial,Helvetica,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif;color:#14161A;-webkit-text-size-adjust:100%;">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F6F2;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" class="ro-container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
        <tr>
          <td class="ro-pad" style="background:#0A0A0A;padding:22px 32px;">
            <span style="color:#C4EE40;font-weight:700;font-size:17px;">${escapeHtml(opts.companyName)}</span>
            ${header ? `<div style="margin-top:8px;color:#FFFFFF;font-size:20px;font-weight:700;line-height:1.35;">${escapeHtml(header)}</div>` : ""}
          </td>
        </tr>
        <tr>
          <td class="ro-pad" style="padding:28px 32px 8px;">
            ${body}
            ${cta}
          </td>
        </tr>
        ${
          footer
            ? `<tr><td class="ro-pad" style="padding:4px 32px 20px;font-size:13px;line-height:1.55;color:#4B5563;">${escapeHtml(footer).replace(/\n/g, "<br>")}</td></tr>`
            : ""
        }
        <tr>
          <td class="ro-pad" style="padding:18px 32px 24px;border-top:1px solid #EEF0EA;font-size:12px;line-height:1.55;color:#6B7280;">
            ${unsubLine}
            ${opts.companyAddress ? `<br>${escapeHtml(opts.companyAddress)}` : ""}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  return { subject, html: encodeUnicodeEntities(doc), previewText, missing: [...missing] };
}

/** Final guard: true if the rendered output still has a {{token}} anywhere. */
export function renderedHasTokens(rendered: Pick<RenderedEmail, "subject" | "html">): boolean {
  return hasUnresolvedTokens(rendered.subject) || hasUnresolvedTokens(rendered.html);
}
