import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { csvRowsToQuestions, parseCsv, questionToCsvRow, toCsv, CSV_COLUMNS, type RowResult } from "@/lib/questionbank/csv";
import { questionContentHash } from "@/lib/questionbank/hash";
import { createQuestionWithVersion } from "@/lib/questionbank/versioning";
import { QuestionBankValidationError } from "@/lib/questionbank/errors";

type Actor = { id: string };

export type ImportPlacement = { subjectId?: string | null; chapterId?: string | null; topicId?: string | null };

async function assertPlacement(p: ImportPlacement) {
  if (p.topicId) {
    const topic = await prisma.topic.findUnique({ where: { id: p.topicId }, select: { chapterId: true, chapter: { select: { subjectId: true } } } });
    if (!topic || (p.chapterId && topic.chapterId !== p.chapterId)) throw new QuestionBankValidationError("The chosen topic doesn't belong to the chosen chapter.");
    return { subjectId: topic.chapter.subjectId, chapterId: topic.chapterId, topicId: p.topicId };
  }
  if (p.chapterId) {
    const chapter = await prisma.chapter.findUnique({ where: { id: p.chapterId }, select: { subjectId: true } });
    if (!chapter) throw new QuestionBankValidationError("Unknown chapter.");
    return { subjectId: chapter.subjectId, chapterId: p.chapterId, topicId: null };
  }
  return { subjectId: p.subjectId ?? null, chapterId: null, topicId: null };
}

/**
 * Dry run (default) validates every row and flags exact duplicates, both
 * against the bank and within the file. Commit creates the valid,
 * non-duplicate rows as DRAFT questions (v1, unreviewed) in the importer's
 * bank — imports never skip review.
 */
export async function importQuestionsCsv(csvText: string, placement: ImportPlacement, actor: Actor, commit: boolean) {
  const { results, headerErrors } = csvRowsToQuestions(parseCsv(csvText));
  if (headerErrors.length) return { headerErrors, rows: [] as (RowResult & { duplicateOf?: string })[], created: 0 };

  const resolved = await assertPlacement(placement);

  const hashes = results.map((r) => (r.ok ? questionContentHash(r.question) : null));
  const existing = await prisma.questionVersion.findMany({
    where: {
      contentHash: { in: hashes.filter((h): h is string => Boolean(h)) },
      question: { isArchived: false },
      OR: [{ currentOf: { isNot: null } }, { reviewedOf: { isNot: null } }],
    },
    select: { contentHash: true, question: { select: { text: true } } },
  });
  const inBank = new Map(existing.map((v) => [v.contentHash!, v.question.text]));
  const seenInFile = new Map<string, number>();

  const rows = results.map((r, i) => {
    const hash = hashes[i];
    if (!r.ok || !hash) return r;
    if (inBank.has(hash)) return { ...r, duplicateOf: `Already in the bank: “${inBank.get(hash)!.slice(0, 80)}”` };
    if (seenInFile.has(hash)) return { ...r, duplicateOf: `Same as row ${seenInFile.get(hash)}` };
    seenInFile.set(hash, r.row);
    return r;
  });

  let created = 0;
  if (commit) {
    for (const r of rows) {
      if (!r.ok || ("duplicateOf" in r && r.duplicateOf)) continue;
      await createQuestionWithVersion({ ...r.question, ...resolved, skills: [], status: "DRAFT", source: "IMPORTED" }, actor);
      created += 1;
    }
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.QUESTIONS_IMPORTED,
      resourceType: "Question",
      metadata: { created, rows: rows.length, ...resolved },
    });
  }
  return { headerErrors: [] as string[], rows, created };
}

/** The author's own bank (or everyone's, for assessments.read holders) as CSV, current versions, answer keys included. */
export async function exportQuestionsCsv(where: { createdById?: string; subjectId?: string; chapterId?: string; topicId?: string }) {
  const questions = await prisma.question.findMany({
    where: { ...where, isArchived: false },
    orderBy: { createdAt: "asc" },
    take: 5000,
    include: { currentVersion: true },
  });
  const rows = questions.map((q) => {
    const v = q.currentVersion;
    return questionToCsvRow({
      type: v?.type ?? q.type,
      text: v?.text ?? q.text,
      content: v?.content ?? q.content,
      explanation: v?.explanation ?? q.explanation,
      hint: v?.hint ?? q.hint,
      difficultyLevel: v?.difficultyLevel ?? q.difficultyLevel,
      cognitiveLevel: v?.cognitiveLevel ?? q.cognitiveLevel,
      defaultMarks: v?.defaultMarks ?? q.defaultMarks,
      defaultNegativeMarks: v?.defaultNegativeMarks ?? q.defaultNegativeMarks,
      estimatedTimeSeconds: v?.estimatedTimeSeconds ?? q.estimatedTimeSeconds,
      tags: q.tags,
      rubric: v?.rubric,
      markingScheme: v?.markingScheme,
      isPYQ: v?.isPYQ,
      sourceRef: v?.sourceRef,
    });
  });
  return toCsv([[...CSV_COLUMNS], ...rows]);
}
