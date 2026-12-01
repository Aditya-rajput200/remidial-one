import type { SyllabusOpName } from "@/lib/validation/curriculum";

export type SyllabusStatusKey = "DRAFT" | "ACTIVE" | "ARCHIVED";

/**
 * What may change in a syllabus, by status (§B3):
 * - DRAFT: anything.
 * - ACTIVE: students are learning against it, and later phases hang
 *   questions, mastery and reports off its topics/objectives — so it can grow
 *   and be reworded, but nothing may be removed. Deep changes go through
 *   "clone → new DRAFT version → publish".
 *   Prerequisite edges carry no history, so they stay editable.
 * - ARCHIVED: read-only history.
 */
const DESTRUCTIVE_OPS: ReadonlySet<SyllabusOpName> = new Set([
  "deleteChapter",
  "deleteTopic",
  "deleteObjective",
  "deleteMisconception",
]);

export function canApplyOp(status: SyllabusStatusKey, op: SyllabusOpName): { ok: true } | { ok: false; reason: string } {
  if (status === "ARCHIVED") {
    return { ok: false, reason: "This syllabus is archived and read-only. Clone it to make a new version." };
  }
  if (status === "ACTIVE" && DESTRUCTIVE_OPS.has(op)) {
    return {
      ok: false,
      reason: "Items can't be deleted from a published syllabus — students may already be learning against them. Clone it into a new draft version to restructure.",
    };
  }
  return { ok: true };
}

export function canPublish(input: {
  status: SyllabusStatusKey;
  chapterCount: number;
  topicCount: number;
}): { ok: true } | { ok: false; reason: string } {
  if (input.status !== "DRAFT") return { ok: false, reason: "Only a draft syllabus can be published." };
  if (input.chapterCount === 0) return { ok: false, reason: "Add at least one chapter before publishing." };
  if (input.topicCount === 0) return { ok: false, reason: "Add at least one topic before publishing." };
  return { ok: true };
}

export function canDeleteSyllabus(status: SyllabusStatusKey): boolean {
  return status === "DRAFT";
}
