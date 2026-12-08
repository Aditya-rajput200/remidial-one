import "server-only";
import { prisma } from "@/lib/db/prisma";
import { emailTemplateSchema, whatsappTemplateSchema, automationSchema } from "@/lib/communication/validation";
import { emailTemplateData, whatsappTemplateData } from "@/lib/communication/templates.server";
import { whatsappProblems } from "@/lib/communication/whatsappPayload";
import { automationProblems, saveAutomation } from "@/lib/communication/automationSave.server";
import { STARTER_AUTOMATIONS, STARTER_EMAIL_TEMPLATES, STARTER_WHATSAPP_TEMPLATES } from "@/lib/communication/starterLibrary";

export type StarterInstallResult = {
  emailTemplates: { created: string[]; skipped: string[] };
  whatsappTemplates: { created: string[]; skipped: string[] };
  automations: { created: string[]; skipped: string[] };
  problems: string[];
};

/**
 * Installs the starter library. Idempotent by name: anything that already
 * exists (including copies an admin has edited) is left untouched.
 *
 * Email templates are created ACTIVE so automations can use them; WhatsApp
 * templates are DRAFT until submitted to and approved by Meta; automations
 * are DRAFT so nothing sends until an admin reviews and activates a flow.
 */
export async function installStarterLibrary(actorId: string, opts: { automations?: boolean } = {}): Promise<StarterInstallResult> {
  const result: StarterInstallResult = {
    emailTemplates: { created: [], skipped: [] },
    whatsappTemplates: { created: [], skipped: [] },
    automations: { created: [], skipped: [] },
    problems: [],
  };

  const existingEmail = await prisma.emailTemplate.findMany({ select: { id: true, name: true, status: true } });
  const emailByName = new Map(existingEmail.map((t) => [t.name, t]));
  for (const t of STARTER_EMAIL_TEMPLATES) {
    if (emailByName.has(t.name)) {
      result.emailTemplates.skipped.push(t.name);
      continue;
    }
    try {
      const input = emailTemplateSchema.parse({ ...t, status: "ACTIVE" });
      const created = await prisma.emailTemplate.create({
        data: { ...emailTemplateData(input), status: "ACTIVE", createdById: actorId, updatedById: actorId },
        select: { id: true, name: true, status: true },
      });
      emailByName.set(created.name, created);
      result.emailTemplates.created.push(t.name);
    } catch (error) {
      result.problems.push(`Email template "${t.name}": ${error instanceof Error ? error.message : "could not be created"}`);
    }
  }

  const existingWa = new Set((await prisma.whatsAppTemplate.findMany({ select: { name: true } })).map((t) => t.name));
  for (const t of STARTER_WHATSAPP_TEMPLATES) {
    if (existingWa.has(t.name)) {
      result.whatsappTemplates.skipped.push(t.name);
      continue;
    }
    try {
      const input = whatsappTemplateSchema.parse({ ...t, status: "DRAFT" });
      const problems = whatsappProblems({ ...input, buttons: input.buttons, variableExamples: input.variableExamples });
      if (problems.length) throw new Error(problems.join(" "));
      await prisma.whatsAppTemplate.create({ data: { ...whatsappTemplateData(input), status: "DRAFT", createdById: actorId, updatedById: actorId } });
      result.whatsappTemplates.created.push(t.name);
    } catch (error) {
      result.problems.push(`WhatsApp template "${t.name}": ${error instanceof Error ? error.message : "could not be created"}`);
    }
  }

  if (opts.automations !== false) {
    const existingAuto = new Set((await prisma.emailAutomation.findMany({ select: { name: true } })).map((a) => a.name));
    for (const a of STARTER_AUTOMATIONS) {
      if (existingAuto.has(a.name)) {
        result.automations.skipped.push(a.name);
        continue;
      }
      try {
        const missing = a.steps.filter((s) => s.template && !emailByName.has(s.template)).map((s) => s.template);
        if (missing.length) throw new Error(`missing email template(s): ${[...new Set(missing)].join(", ")}`);
        const input = automationSchema.parse({
          name: a.name,
          description: a.description,
          audience: a.audience,
          trigger: a.trigger,
          triggerConfig: a.triggerConfig ?? {},
          purpose: a.purpose,
          entryStepKey: a.steps[0]?.key ?? null,
          steps: a.steps.map((s) => ({
            key: s.key,
            type: s.type,
            templateId: s.template ? emailByName.get(s.template)!.id : null,
            waitMinutes: s.waitMinutes ?? null,
            condition: s.condition ?? null,
            nextKey: s.nextKey ?? null,
            trueKey: s.trueKey ?? null,
            falseKey: s.falseKey ?? null,
          })),
        });
        const problems = automationProblems(input);
        if (problems.length) throw new Error(problems.join(" "));
        await saveAutomation(input, actorId);
        result.automations.created.push(a.name);
      } catch (error) {
        result.problems.push(`Automation "${a.name}": ${error instanceof Error ? error.message : "could not be created"}`);
      }
    }
  }
  return result;
}
