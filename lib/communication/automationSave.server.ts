import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { z } from "zod";
import type { automationSchema } from "@/lib/communication/validation";
import { validateFlow, type StepInput } from "@/lib/communication/automationGraph";
import { validateFilter, type FilterGroup } from "@/lib/communication/filters";
import { TRIGGERS } from "@/lib/communication/constants";
import { CommunicationError } from "@/lib/communication/errors";

type Input = z.infer<typeof automationSchema>;

export function automationProblems(input: Input): string[] {
  const problems: string[] = [];
  const trig = TRIGGERS.find((t) => t.key === input.trigger);
  if (!trig?.audiences.includes(input.audience)) problems.push(`"${trig?.label ?? input.trigger}" isn't available for this audience.`);
  if (input.entryFilter) problems.push(...validateFilter(input.audience, input.entryFilter as FilterGroup).map((e) => `Entry filter: ${e}`));
  problems.push(...validateFlow(input.audience, input.entryStepKey, input.steps as StepInput[]));
  return problems;
}

/**
 * Saves the automation and upserts its steps by stable key inside one
 * transaction. Removed steps are deleted; executions sitting on a removed
 * step finish cleanly the next time they run.
 */
export async function saveAutomation(input: Input, actorId: string, id?: string) {
  const templateIds = [...new Set(input.steps.map((s) => s.templateId).filter((t): t is string => !!t))];
  if (templateIds.length) {
    const found = await prisma.emailTemplate.count({ where: { id: { in: templateIds } } });
    if (found !== templateIds.length) throw new CommunicationError("One of the chosen email templates no longer exists.");
  }
  const base = {
    name: input.name,
    description: input.description?.trim() || null,
    audience: input.audience,
    trigger: input.trigger,
    triggerConfig: (input.triggerConfig ?? {}) as Prisma.InputJsonValue,
    entryFilter: (input.entryFilter ?? undefined) as Prisma.InputJsonValue | undefined,
    purpose: input.purpose,
    fromName: input.fromName?.trim() || null,
    replyTo: input.replyTo || null,
    entryStepKey: input.entryStepKey ?? null,
    updatedById: actorId,
  };
  return prisma.$transaction(async (tx) => {
    const automation = id
      ? await tx.emailAutomation.update({ where: { id }, data: base })
      : await tx.emailAutomation.create({ data: { ...base, status: "DRAFT", createdById: actorId } });
    const keys = input.steps.map((s) => s.key);
    await tx.automationStep.deleteMany({ where: { automationId: automation.id, key: { notIn: keys } } });
    for (const s of input.steps) {
      const data = {
        type: s.type,
        templateId: s.type === "SEND_EMAIL" ? s.templateId || null : null,
        waitMinutes: s.type === "WAIT" ? s.waitMinutes ?? null : null,
        condition: (s.type === "CONDITION" ? s.condition : undefined) as Prisma.InputJsonValue | undefined,
        nextKey: s.type === "CONDITION" ? null : s.nextKey || null,
        trueKey: s.type === "CONDITION" ? s.trueKey || null : null,
        falseKey: s.type === "CONDITION" ? s.falseKey || null : null,
      };
      await tx.automationStep.upsert({
        where: { automationId_key: { automationId: automation.id, key: s.key } },
        create: { automationId: automation.id, key: s.key, ...data },
        update: data,
      });
    }
    return automation;
  });
}
