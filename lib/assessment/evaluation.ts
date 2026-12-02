import "server-only";
import { prisma } from "@/lib/db/prisma";
import { AttemptStateError } from "@/lib/assessment/errors";
import { computeResultMetrics, type EnrichedAttempt } from "@/lib/assessment/analytics/metrics";
import { persistResultMetrics, recomputeAssessmentMetric, recomputeQuestionMetric } from "@/lib/assessment/analytics/persist";
import { recomputeEvaluationStatus } from "@/lib/assessment/lifecycle";
import { validateRubricScores } from "@/lib/assessment/ai/rubricGate";
import { scheduleLearningUpdate } from "@/lib/learning/afterPublish";
import { createNotification } from "@/lib/notifications/create";

/**
 * Educator finalizes marks for one subjective answer — the only path that
 * can set Evaluation.finalMarks (AI output is only ever a draft). Phase 5:
 * - optional per-criterion rubricScores, validated against the pinned
 *   version's rubric (each within its max, summing to the final mark);
 * - every change after the first finalize needs a reason, and every finalize
 *   appends an EvaluationRevision (reviewer, previous, new, reason);
 * - once the result is PUBLISHED, marks can only change through an ACCEPTED
 *   ReevaluationRequest for this answer — which this then resolves, and the
 *   result is re-published with the corrected totals and mastery recomputed.
 */
export async function finalizeEvaluation(
  evaluationId: string,
  marks: number,
  feedback: string | undefined,
  evaluatorId: string,
  options: { reason?: string | null; rubricScores?: { id: string; marks: number }[] | null } = {},
) {
  const evaluation = await prisma.evaluation.findUniqueOrThrow({
    where: { id: evaluationId },
    include: {
      questionAttempt: {
        include: {
          moduleQuestion: true,
          questionVersion: { select: { rubric: true } },
          studentAssessment: { include: { result: { select: { id: true, status: true } }, student: { select: { userId: true } } } },
          reevaluationRequests: { where: { status: "ACCEPTED" }, select: { id: true } },
        },
      },
    },
  });

  const qa = evaluation.questionAttempt;
  const result = qa.studentAssessment.result;
  const acceptedRequests = qa.reevaluationRequests;
  if (result?.status === "PUBLISHED" && acceptedRequests.length === 0) {
    throw new AttemptStateError("This result is published. Marks can only change through an accepted re-evaluation request.");
  }

  const maxMarks = Number(qa.moduleQuestion.marks);
  if (marks < 0 || marks > maxMarks) {
    throw new AttemptStateError(`Marks must be between 0 and ${maxMarks}`);
  }
  if (options.rubricScores?.length) {
    const problem = validateRubricScores(qa.questionVersion?.rubric, options.rubricScores, marks);
    if (problem) throw new AttemptStateError(problem);
  }
  const wasFinal = evaluation.status === "FINALIZED";
  const previousMarks = evaluation.finalMarks === null ? null : Number(evaluation.finalMarks);
  const reason = options.reason?.trim() || null;
  if (wasFinal && previousMarks !== marks && !reason) {
    throw new AttemptStateError("Give a reason for changing a mark that was already finalized.");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.evaluation.update({
      where: { id: evaluationId },
      data: {
        finalMarks: marks,
        feedback,
        status: "FINALIZED",
        evaluatedById: evaluatorId,
        evaluatedAt: now,
        ...(options.rubricScores?.length ? { rubricScores: options.rubricScores } : {}),
      },
    }),
    prisma.evaluationRevision.create({
      data: { evaluationId, reviewerId: evaluatorId, previousMarks, newMarks: marks, reason: reason ?? (wasFinal ? null : "First evaluation") },
    }),
    prisma.studentQuestionAttempt.update({
      where: { id: evaluation.questionAttemptId },
      data: { isCorrect: marks > 0, marksObtained: marks },
    }),
    ...acceptedRequests.map((r) =>
      prisma.reevaluationRequest.update({
        where: { id: r.id },
        data: { status: "RESOLVED", resolvedAt: now, resolvedById: evaluatorId, resolution: reason ?? `Re-marked: ${previousMarks ?? "–"} → ${marks}` },
      }),
    ),
  ]);

  const recomputed = await recomputeAttemptResult(qa.studentAssessmentId);
  await recomputeQuestionMetric(qa.questionId).catch(() => undefined);
  await recomputeEvaluationStatus(qa.studentAssessment.assessmentId);

  // A reopened result goes straight back to PUBLISHED once nothing is pending,
  // and mastery/XP are recomputed from the corrected evidence (replacing, not adding).
  if (acceptedRequests.length && recomputed.status === "READY_TO_PUBLISH") {
    await prisma.assessmentResult.update({ where: { id: recomputed.id }, data: { status: "PUBLISHED", publishedAt: now, publishedById: evaluatorId } });
    scheduleLearningUpdate(qa.studentAssessmentId);
    await createNotification({
      userId: qa.studentAssessment.student.userId,
      type: "REEVALUATION_UPDATE",
      title: "Your re-evaluation is done",
      body: previousMarks === marks ? "Your teacher re-checked the answer; the mark stays the same." : `Your mark changed from ${previousMarks ?? "–"} to ${marks}.`,
      linkUrl: `/student/assessments/${qa.studentAssessment.assessmentId}/result`,
    }).catch(() => undefined);
  }
}

/** Re-derives StudentAssessment totals + AssessmentResult + all precomputed metrics from every questionAttempt — called after any mark change. */
export async function recomputeAttemptResult(studentAssessmentId: string) {
  const attempt = await prisma.studentAssessment.findUniqueOrThrow({
    where: { id: studentAssessmentId },
    include: {
      assessment: { select: { id: true } },
      questionAttempts: { include: { question: true, questionVersion: true, moduleQuestion: true, evaluation: true } },
    },
  });

  const enriched: EnrichedAttempt[] = attempt.questionAttempts.map((qa) => ({
    isCorrect: qa.isCorrect,
    attempted: qa.marksObtained !== null || qa.evaluation !== null,
    marksObtained: qa.marksObtained !== null ? Number(qa.marksObtained) : null,
    maxMarks: Number(qa.moduleQuestion.marks),
    timeSpentSeconds: qa.timeSpentSeconds,
    type: qa.questionVersion?.type ?? qa.question.type,
    chapterId: qa.question.chapterId,
    topicId: qa.question.topicId,
    cognitiveLevel: qa.questionVersion?.cognitiveLevel ?? qa.question.cognitiveLevel,
    skills: qa.questionVersion?.skills ?? qa.question.skills,
  }));

  const totalMaxMarks = enriched.reduce((sum, a) => sum + a.maxMarks, 0);
  const totalMarksObtained = enriched.reduce((sum, a) => sum + (a.marksObtained ?? 0), 0);
  const attemptedCount = enriched.filter((a) => a.attempted).length;
  const correctCount = enriched.filter((a) => a.isCorrect === true).length;
  const accuracyPercent = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;
  const percentage = totalMaxMarks > 0 ? (totalMarksObtained / totalMaxMarks) * 100 : 0;

  const pendingCount = attempt.questionAttempts.filter(
    (qa) => qa.evaluation && qa.evaluation.status !== "FINALIZED",
  ).length;

  await prisma.studentAssessment.update({
    where: { id: studentAssessmentId },
    data: { totalMarksObtained, totalMaxMarks, accuracyPercent },
  });

  const result = await prisma.assessmentResult.update({
    where: { studentAssessmentId },
    data: {
      totalMarksObtained,
      totalMaxMarks,
      percentage,
      accuracyPercent,
      status: pendingCount > 0 ? "UNDER_REVIEW" : "READY_TO_PUBLISH",
    },
  });

  const metrics = computeResultMetrics(enriched);
  await persistResultMetrics(result.id, metrics);
  await recomputeAssessmentMetric(attempt.assessment.id);

  return result;
}
