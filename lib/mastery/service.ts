import "server-only";
import { prisma } from "@/lib/db/prisma";
import { isSubjectiveType } from "@/lib/assessment/scoring";
import type { QuestionTypeKey } from "@/lib/validation/question";
import { computeMastery } from "@/lib/mastery/compute";

/**
 * Evidence + mastery persistence (§B5). Evidence is written only from a
 * PUBLISHED result and only for trusted items:
 * - objective items that were answered (auto-scored deterministically), or
 * - written items whose Evaluation is FINALIZED by an educator.
 * AI-only, pending, unreadable and unanswered items never count (product
 * rule 5). Rows are keyed by questionAttemptId, so a re-evaluation replaces
 * its row; mastery is then recomputed from all rows (never incremented).
 */

export type LevelChange = { topicId: string; from: number; to: number };

export async function recordEvidenceForAttempt(studentAssessmentId: string): Promise<{ studentId: string; topicIds: string[] }> {
  const attempt = await prisma.studentAssessment.findUnique({
    where: { id: studentAssessmentId },
    select: {
      studentId: true,
      submittedAt: true,
      assessment: { select: { kind: true } },
      result: { select: { status: true } },
      questionAttempts: {
        select: {
          id: true,
          isCorrect: true,
          marksObtained: true,
          committedAt: true,
          question: { select: { topicId: true, type: true, difficultyLevel: true } },
          questionVersion: { select: { type: true, difficultyLevel: true } },
          moduleQuestion: { select: { marks: true } },
          answer: { select: { id: true } },
          evaluation: { select: { status: true } },
        },
      },
    },
  });
  if (!attempt) return { studentId: "", topicIds: [] };
  if (attempt.result?.status !== "PUBLISHED") return { studentId: attempt.studentId, topicIds: [] };

  const occurredAt = attempt.submittedAt ?? new Date();
  const trusted: { questionAttemptId: string; topicId: string; difficultyLevel: number; credit: number; occurredAt: Date }[] = [];
  const untrustedIds: string[] = [];

  for (const qa of attempt.questionAttempts) {
    const topicId = qa.question.topicId;
    const type = (qa.questionVersion?.type ?? qa.question.type) as QuestionTypeKey;
    const subjective = isSubjectiveType(type);
    const answered = Boolean(qa.answer) || Boolean(qa.evaluation);
    const ok =
      topicId &&
      answered &&
      qa.marksObtained !== null &&
      (!subjective || qa.evaluation?.status === "FINALIZED");
    if (!ok) {
      untrustedIds.push(qa.id);
      continue;
    }
    const max = Number(qa.moduleQuestion.marks);
    trusted.push({
      questionAttemptId: qa.id,
      topicId: topicId!,
      difficultyLevel: qa.questionVersion?.difficultyLevel ?? qa.question.difficultyLevel,
      credit: max > 0 ? Math.min(1, Math.max(0, Number(qa.marksObtained) / max)) : 0,
      // Practice items count from the moment they were checked.
      occurredAt: qa.committedAt ?? occurredAt,
    });
  }

  await prisma.$transaction([
    ...(untrustedIds.length ? [prisma.masteryEvidence.deleteMany({ where: { questionAttemptId: { in: untrustedIds } } })] : []),
    ...trusted.map((t) =>
      prisma.masteryEvidence.upsert({
        where: { questionAttemptId: t.questionAttemptId },
        update: { topicId: t.topicId, difficultyLevel: t.difficultyLevel, credit: t.credit, occurredAt: t.occurredAt, assessmentKind: attempt.assessment.kind },
        create: { ...t, studentId: attempt.studentId, assessmentKind: attempt.assessment.kind },
      }),
    ),
  ]);

  return { studentId: attempt.studentId, topicIds: [...new Set(trusted.map((t) => t.topicId))] };
}

/** Recomputes TopicMastery for these topics from all evidence. Returns level changes. */
export async function recomputeMastery(studentId: string, topicIds: string[], nowMs = Date.now()): Promise<LevelChange[]> {
  if (!studentId || !topicIds.length) return [];
  const [evidence, existing, prerequisites] = await Promise.all([
    prisma.masteryEvidence.findMany({
      where: { studentId, topicId: { in: topicIds } },
      select: { topicId: true, occurredAt: true, difficultyLevel: true, credit: true },
    }),
    prisma.topicMastery.findMany({ where: { studentId, topicId: { in: topicIds } } }),
    prisma.topicPrerequisite.findMany({ where: { topicId: { in: topicIds } }, select: { topicId: true, prerequisiteTopicId: true } }),
  ]);
  const prereqLevels = new Map(
    (
      await prisma.topicMastery.findMany({
        where: { studentId, topicId: { in: prerequisites.map((p) => p.prerequisiteTopicId) } },
        select: { topicId: true, level: true },
      })
    ).map((m) => [m.topicId, m.level]),
  );
  const before = new Map(existing.map((m) => [m.topicId, m.level]));
  const changes: LevelChange[] = [];

  for (const topicId of topicIds) {
    const rows = evidence
      .filter((e) => e.topicId === topicId)
      .map((e) => ({ occurredAt: e.occurredAt.getTime(), difficultyLevel: e.difficultyLevel, credit: Number(e.credit) }));
    // Only prerequisites the student has actually studied gate level 4.
    const known = prerequisites.filter((p) => p.topicId === topicId && prereqLevels.has(p.prerequisiteTopicId));
    const prerequisiteMinLevel = known.length ? Math.min(...known.map((p) => prereqLevels.get(p.prerequisiteTopicId)!)) : null;
    const r = computeMastery(rows, { nowMs, prerequisiteMinLevel });

    const data = {
      level: r.level,
      score: r.score,
      evidenceCount: r.evidenceCount,
      distinctDays: r.distinctDays,
      lastEvidenceAt: r.lastEvidenceAt ? new Date(r.lastEvidenceAt) : null,
      nextReviewAt: r.nextReviewAt ? new Date(r.nextReviewAt) : null,
      reachedLevelAt: r.reachedLevelAt ? new Date(r.reachedLevelAt) : null,
    };
    await prisma.topicMastery.upsert({
      where: { studentId_topicId: { studentId, topicId } },
      update: data,
      create: { studentId, topicId, ...data },
    });
    const from = before.get(topicId) ?? 1;
    if (from !== r.level) changes.push({ topicId, from, to: r.level });
  }
  return changes;
}

/** Rebuilds everything for one student from their published results (idempotent). */
export async function rebuildStudentMastery(studentId: string) {
  const attempts = await prisma.studentAssessment.findMany({
    where: { studentId, result: { status: "PUBLISHED" } },
    select: { id: true },
  });
  const topics = new Set<string>();
  for (const a of attempts) for (const t of (await recordEvidenceForAttempt(a.id)).topicIds) topics.add(t);
  const all = await prisma.masteryEvidence.findMany({ where: { studentId }, select: { topicId: true }, distinct: ["topicId"] });
  for (const t of all) topics.add(t.topicId);
  return recomputeMastery(studentId, [...topics]);
}
