import { whatsappHref } from "@/lib/seo";

export type WhatsappContext = {
  classLevel?: string;
  subject?: string;
  board?: string;
  /** What the student needs, e.g. "help catching up", "board exam revision". */
  need?: string;
  pagePath?: string;
  studentName?: string;
};

/**
 * Prefilled WhatsApp message built from the page the visitor is on, so the
 * counsellor sees class, subject and need without asking again. Pure — tested.
 */
export function buildWhatsappMessage(ctx: WhatsappContext): string {
  const what = [ctx.board, ctx.classLevel ? `Class ${ctx.classLevel.replace(/^class\s*/i, "")}` : null, ctx.subject]
    .filter(Boolean)
    .join(" ");
  const greeting = ctx.studentName ? `Hi Remedial One! I'm ${ctx.studentName}.` : "Hi Remedial One!";
  const ask = what
    ? `I'm looking for ${ctx.need ?? "one-to-one support"} for ${what}.`
    : `I'm looking for ${ctx.need ?? "one-to-one tuition"}.`;
  const from = ctx.pagePath ? ` I found you while browsing ${ctx.pagePath}.` : "";
  return `${greeting} ${ask} Could you explain how the free learning-gap assessment works and suggest the next step?${from}`;
}

export function contextualWhatsappHref(ctx: WhatsappContext): string {
  return whatsappHref(buildWhatsappMessage(ctx));
}
