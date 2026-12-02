import "server-only";
import { prisma } from "@/lib/db/prisma";

export type DuplicateHit = { id: string; text: string; similarity?: number };

/**
 * Exact duplicates: other live questions whose current or reviewed version
 * has the same content hash (lib/questionbank/hash.ts). Blocks review
 * submission — the reviewer should never see the same question twice.
 */
export async function findExactDuplicates(contentHash: string, excludeQuestionId?: string): Promise<DuplicateHit[]> {
  const versions = await prisma.questionVersion.findMany({
    where: {
      contentHash,
      ...(excludeQuestionId ? { questionId: { not: excludeQuestionId } } : {}),
      question: { isArchived: false },
      OR: [{ currentOf: { isNot: null } }, { reviewedOf: { isNot: null } }],
    },
    select: { question: { select: { id: true, text: true } } },
    take: 5,
  });
  const seen = new Map<string, DuplicateHit>();
  for (const v of versions) seen.set(v.question.id, { id: v.question.id, text: v.question.text });
  return [...seen.values()];
}

/**
 * Near duplicates by trigram similarity on the stem (pg_trgm, added in
 * migration 20261202150000_question_versioning). Advisory only — shown to the
 * author and reviewer, never blocking. Returns [] if the extension is missing.
 */
export async function findNearDuplicates(
  text: string,
  options: { subjectId?: string | null; excludeQuestionId?: string; threshold?: number } = {},
): Promise<DuplicateHit[]> {
  const threshold = options.threshold ?? 0.6;
  try {
    const rows = await prisma.$queryRaw<{ id: string; text: string; similarity: number }[]>`
      SELECT q."id", q."text", similarity(q."text", ${text})::float AS similarity
      FROM "Question" q
      WHERE q."isArchived" = false
        AND q."text" % ${text}
        AND similarity(q."text", ${text}) >= ${threshold}
        AND (${options.excludeQuestionId ?? null}::text IS NULL OR q."id" <> ${options.excludeQuestionId ?? null}::text)
        AND (${options.subjectId ?? null}::text IS NULL OR q."subjectId" = ${options.subjectId ?? null}::text)
      ORDER BY similarity DESC
      LIMIT 5`;
    return rows.map((r) => ({ id: r.id, text: r.text, similarity: Math.round(r.similarity * 100) / 100 }));
  } catch {
    return [];
  }
}
