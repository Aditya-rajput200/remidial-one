import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { loadAccessibleAttempt } from "@/lib/assessment/access";
import { errorResponse } from "@/lib/api/respond";
import { effectiveQuestion } from "@/lib/assessment/questionView";

const QUEUE_ORDER = ["REEVALUATION", "UNREADABLE", "LOW_CONFIDENCE", "NO_RUBRIC", "AI_DRAFT", "MANUAL"];

/**
 * Per-student evaluation workspace: every written answer with the pinned
 * version's question, expected answer and rubric, the student's answer, the
 * gated AI draft (criteria, confidence, readability), why it's queued, the
 * revision trail, and any re-evaluation request. Items needing the most
 * human judgement come first.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ studentAssessmentId: string }> }) {
  try {
    const user = await requireUser();
    const { studentAssessmentId } = await params;
    const { attempt } = await loadAccessibleAttempt(studentAssessmentId, user);

    const [questionAttempts, result] = await Promise.all([
      prisma.studentQuestionAttempt.findMany({
        where: { studentAssessmentId, evaluation: { isNot: null } },
        include: {
          moduleQuestion: true,
          question: true,
          questionVersion: true,
          answer: { include: { attachments: true } },
          evaluation: {
            include: {
              aiEvaluation: true,
              revisions: { orderBy: { createdAt: "asc" }, include: { reviewer: { select: { name: true } } } },
            },
          },
          reevaluationRequests: {
            where: { status: { in: ["OPEN", "ACCEPTED"] } },
            select: { id: true, status: true, reason: true, createdAt: true },
          },
        },
        orderBy: { moduleQuestion: { order: "asc" } },
      }),
      prisma.assessmentResult.findUnique({ where: { studentAssessmentId }, select: { status: true } }),
    ]);

    const items = questionAttempts.map((qa) => {
      const shown = effectiveQuestion(qa.question, qa.questionVersion);
      const ev = qa.evaluation!;
      const reeval = qa.reevaluationRequests[0] ?? null;
      return {
        questionAttemptId: qa.id,
        evaluationId: ev.id,
        evaluationStatus: ev.status,
        queueReason: ev.queueReason,
        maxMarks: qa.moduleQuestion.marks,
        finalMarks: ev.finalMarks,
        feedback: ev.feedback,
        rubricScores: ev.rubricScores,
        question: {
          id: shown.id,
          type: shown.type,
          text: shown.text,
          content: shown.content,
          rubric: shown.rubric,
          versionNo: shown.versionNo,
          passage: shown.passage,
        },
        answer: qa.answer ? { response: qa.answer.response, attachments: qa.answer.attachments } : null,
        aiEvaluation: ev.aiEvaluation,
        revisions: ev.revisions.map((r) => ({
          id: r.id,
          previousMarks: r.previousMarks,
          newMarks: r.newMarks,
          reason: r.reason,
          reviewer: r.reviewer.name,
          createdAt: r.createdAt,
        })),
        reevaluation: reeval,
        // Marks are editable before publication, or after it only while a re-check is accepted.
        editable: result?.status !== "PUBLISHED" || reeval?.status === "ACCEPTED",
      };
    });
    items.sort((a, b) => QUEUE_ORDER.indexOf(a.queueReason ?? "MANUAL") - QUEUE_ORDER.indexOf(b.queueReason ?? "MANUAL"));

    return NextResponse.json({
      studentId: attempt.student.userId,
      assessmentId: attempt.assessment.id,
      resultStatus: result?.status ?? null,
      items,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
