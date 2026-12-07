/**
 * Automation flow graph: validation + traversal. Pure, client-safe.
 *
 * A flow is a set of nodes linked by stable keys:
 *   SEND_EMAIL --next--> …    WAIT --next--> …
 *   CONDITION --true--> … / --false--> …
 * No cycles (a contact can't loop forever), every reference must resolve.
 */
import { validateFilter, type FilterGroup } from "@/lib/communication/filters";
import type { CommAudienceKey } from "@/lib/communication/constants";

export type StepType = "SEND_EMAIL" | "WAIT" | "CONDITION";

export type StepInput = {
  key: string;
  type: StepType;
  templateId?: string | null;
  waitMinutes?: number | null;
  condition?: FilterGroup | null;
  nextKey?: string | null;
  trueKey?: string | null;
  falseKey?: string | null;
};

export const MAX_STEPS = 50;
export const MAX_WAIT_MINUTES = 60 * 24 * 180;

export function validateFlow(audience: CommAudienceKey, entryKey: string | null | undefined, steps: StepInput[]): string[] {
  const errors: string[] = [];
  if (steps.length === 0) return ["Add at least one step."];
  if (steps.length > MAX_STEPS) errors.push(`An automation can have at most ${MAX_STEPS} steps.`);
  const byKey = new Map<string, StepInput>();
  for (const s of steps) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(s.key)) errors.push(`Step key "${s.key}" is invalid.`);
    if (byKey.has(s.key)) errors.push(`Duplicate step key "${s.key}".`);
    byKey.set(s.key, s);
  }
  if (!entryKey || !byKey.has(entryKey)) errors.push("The automation needs a first step.");

  steps.forEach((s, i) => {
    const label = `Step ${i + 1}`;
    if (s.type === "SEND_EMAIL" && !s.templateId) errors.push(`${label}: choose an email template.`);
    if (s.type === "WAIT") {
      const m = Number(s.waitMinutes);
      if (!Number.isInteger(m) || m < 1 || m > MAX_WAIT_MINUTES) errors.push(`${label}: wait must be between 1 minute and 180 days.`);
    }
    if (s.type === "CONDITION") {
      if (!s.condition || ((s.condition.rules?.length ?? 0) === 0 && (s.condition.groups?.length ?? 0) === 0))
        errors.push(`${label}: add at least one condition rule.`);
      else errors.push(...validateFilter(audience, s.condition).map((e) => `${label}: ${e}`));
    }
    for (const ref of [s.nextKey, s.trueKey, s.falseKey]) {
      if (ref && !byKey.has(ref)) errors.push(`${label} points to a step that doesn't exist.`);
    }
    if (s.type !== "CONDITION" && (s.trueKey || s.falseKey)) errors.push(`${label}: only conditions can branch.`);
  });

  // Cycle check (DFS over all edges).
  const state = new Map<string, 1 | 2>();
  const visit = (key: string): boolean => {
    if (state.get(key) === 1) return true;
    if (state.get(key) === 2) return false;
    state.set(key, 1);
    const s = byKey.get(key);
    const outs = s ? [s.nextKey, s.trueKey, s.falseKey].filter((k): k is string => !!k && byKey.has(k)) : [];
    for (const k of outs) if (visit(k)) return true;
    state.set(key, 2);
    return false;
  };
  for (const s of steps) {
    if (visit(s.key)) {
      errors.push("The flow loops back on itself — a contact could never finish.");
      break;
    }
  }
  return [...new Set(errors)];
}

/** The key that follows `step`; `conditionResult` is required for CONDITION. */
export function followingKey(step: Pick<StepInput, "type" | "nextKey" | "trueKey" | "falseKey">, conditionResult?: boolean): string | null {
  if (step.type === "CONDITION") return (conditionResult ? step.trueKey : step.falseKey) ?? null;
  return step.nextKey ?? null;
}

/** "1 day 2 hours" style label for a wait. */
export function formatWait(minutes: number | null | undefined): string {
  const m = Number(minutes) || 0;
  if (m <= 0) return "0 minutes";
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  const parts = [];
  if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (mins) parts.push(`${mins} minute${mins === 1 ? "" : "s"}`);
  return parts.join(" ");
}
