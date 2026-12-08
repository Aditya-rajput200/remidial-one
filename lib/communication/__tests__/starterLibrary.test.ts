import { describe, expect, it } from "vitest";
import { STARTER_AUTOMATIONS, STARTER_EMAIL_TEMPLATES, STARTER_WHATSAPP_TEMPLATES } from "@/lib/communication/starterLibrary";
import { automationSchema, emailTemplateSchema, whatsappTemplateSchema } from "@/lib/communication/validation";
import { incompatibleVariables, unknownVariables, exampleValues } from "@/lib/communication/variables";
import { whatsappProblems } from "@/lib/communication/whatsappPayload";
import { validateFlow, type StepInput } from "@/lib/communication/automationGraph";
import { validateFilter } from "@/lib/communication/filters";
import { TRIGGERS } from "@/lib/communication/constants";
import { renderEmail, renderedHasTokens } from "@/lib/communication/emailLayout";

// Any emoji / pictograph. The library is deliberately emoji-free.
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
const textOf = (o: object) => JSON.stringify(o);

describe("starter library", () => {
  it("has unique names", () => {
    for (const list of [STARTER_EMAIL_TEMPLATES, STARTER_WHATSAPP_TEMPLATES, STARTER_AUTOMATIONS]) {
      const names = list.map((x) => x.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("contains no emojis", () => {
    for (const x of [...STARTER_EMAIL_TEMPLATES, ...STARTER_WHATSAPP_TEMPLATES, ...STARTER_AUTOMATIONS]) expect(textOf(x)).not.toMatch(EMOJI);
  });

  it.each(STARTER_EMAIL_TEMPLATES.map((t) => [t.name, t] as const))("email %s is valid and renders fully", (_, t) => {
    expect(() => emailTemplateSchema.parse(t)).not.toThrow();
    expect(unknownVariables(t.subject, t.previewText, t.header, t.bodyHtml, t.footer, t.ctaLabel, t.ctaUrl)).toEqual([]);
    const rendered = renderEmail(t, exampleValues(), { companyName: "Remedial One" });
    expect(rendered.missing).toEqual([]);
    expect(renderedHasTokens(rendered)).toBe(false);
    // With no contact data at all, fallbacks must still produce a sendable email.
    const bare = renderEmail(t, {}, { companyName: "Remedial One" });
    expect(bare.missing).toEqual([]);
  });

  it.each(STARTER_WHATSAPP_TEMPLATES.map((t) => [t.name, t] as const))("WhatsApp %s passes Meta checks", (_, t) => {
    const input = whatsappTemplateSchema.parse(t);
    expect(whatsappProblems({ ...input, buttons: input.buttons, variableExamples: input.variableExamples })).toEqual([]);
  });

  it.each(STARTER_AUTOMATIONS.map((a) => [a.name, a] as const))("automation %s is a valid flow", (_, a) => {
    const trig = TRIGGERS.find((t) => t.key === a.trigger)!;
    expect(trig.audiences).toContain(a.audience);
    const steps: StepInput[] = a.steps.map((s) => ({ ...s, templateId: s.template ?? null, condition: s.condition ?? null }));
    expect(validateFlow(a.audience, a.steps[0].key, steps)).toEqual([]);
    for (const s of a.steps) {
      if (s.condition) expect(validateFilter(a.audience, s.condition)).toEqual([]);
      if (s.template) {
        const t = STARTER_EMAIL_TEMPLATES.find((x) => x.name === s.template);
        expect(t, `template ${s.template}`).toBeDefined();
        expect(incompatibleVariables(a.audience, t!.subject, t!.bodyHtml, t!.ctaUrl)).toEqual([]);
      }
    }
    expect(() =>
      automationSchema.parse({ ...a, entryStepKey: a.steps[0].key, steps: steps.map(({ key, type, templateId, waitMinutes, condition, nextKey, trueKey, falseKey }) => ({ key, type, templateId: templateId ? "x" : null, waitMinutes, condition, nextKey, trueKey, falseKey })) }),
    ).not.toThrow();
  });
});
