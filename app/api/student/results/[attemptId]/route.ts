import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { effectiveQuestion } from "@/lib/assessment/questionView";
import { requireOwnAttempt } from "@/lib/assessment/access";
import { toResultQuestionDto } from "@/lib/assessment/dto";

/**
 * The publish gate: a student gets 403 (not "not found yet") until
 * AssessmentResult.publishedAt is set — this is the single, server-side
 * source of truth, never inferred from Assessment.status.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ attemptId: string }> }) {
  try {
    const user = await requireRole("STUDENT");
    const { attemptId } = await params;
    await requireOwnAttempt(attemptId, user);

    const result = await prisma.assessmentResult.findUnique({
      where: { studentAssessmentId: attemptId },
      include: {
        studentAssessment: { include: { assessment: true } },
        chapterMetrics: { include: { chapter: { select: { name: true } } } },
        topicMetrics: { include: { topic: { select: { name: true } } } },
        skillMetrics: true,
        cognitiveMetrics: true,
        questionTypeMetrics: true,
        aiInsight: true,
        feedbackEntries: true,
        recommendations: true,
      },
    });

    if (!result || !result.publishedAt) {
      throw new ForbiddenError("Result not available yet — your mentor hasn't published it.");
    }

    const assessment = result.studentAssessment.assessment;

    let questions: (ReturnType<typeof toResultQuestionDto> & {
      isCorrect: boolean | null;
      marksObtained: number | null;
      maxMarks: number;
      selectionReason: string | null;
      questionAttemptId: string;
      recheckable: boolean;
      recheck: { status: string; resolution: string | null } | null;
    })[] = [];
    if (assessment.resultVisibility !== "SCORE_ONLY") {
      const questionAttempts = await prisma.studentQuestionAttempt.findMany({
        where: { studentAssessmentId: attemptId },
        include: {
          question: true,
          questionVersion: true,
          answer: true,
          moduleQuestion: { select: { order: true, marks: true, reasonDetail: true } },
          evaluation: { select: { status: true } },
          reevaluationRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, resolution: true } },
        },
        orderBy: { moduleQuestion: { order: "asc" } },
      });
      questions = questionAttempts.map((qa) => ({
        ...toResultQuestionDto(effectiveQuestion(qa.question, qa.questionVersion), {
          showCorrectAnswers: assessment.showCorrectAnswers,
          showSolutions: assessment.showSolutions,
        }),
        isCorrect: qa.isCorrect,
        marksObtained: qa.marksObtained === null ? null : Number(qa.marksObtained),
        maxMarks: Number(qa.moduleQuestion.marks),
        selectionReason: qa.moduleQuestion.reasonDetail,
        questionAttemptId: qa.id,
        // Only teacher-marked written answers can be re-checked (objective ones are deterministic).
        recheckable: qa.evaluation?.status === "FINALIZED" && !qa.reevaluationRequests.some((r) => r.status === "OPEN" || r.status === "ACCEPTED"),
        recheck: qa.reevaluationRequests[0] ?? null,
      }));
    }

    return NextResponse.json({
      result: {
        id: result.id,
        totalMarksObtained: result.totalMarksObtained,
        totalMaxMarks: result.totalMaxMarks,
        percentage: result.percentage,
        accuracyPercent: result.accuracyPercent,
        rank: assessment.showRank ? result.rank : null,
        percentile: assessment.showRank ? result.percentile : null,
        overallFeedback: result.overallFeedback,
        publishedAt: result.publishedAt,
        timeSpentSeconds: result.studentAssessment.timeSpentSeconds,
      },
      assessment: {
        id: assessment.id,
        title: assessment.title,
        passingMarks: assessment.passingMarks,
        kind: assessment.kind,
        mode: assessment.mode,
        selfGenerated: Boolean(assessment.ownerStudentId),
      },
      chapterMetrics: result.chapterMetrics,
      topicMetrics: result.topicMetrics,
      skillMetrics: result.skillMetrics,
      cognitiveMetrics: result.cognitiveMetrics,
      questionTypeMetrics: result.questionTypeMetrics,
      aiInsight: result.aiInsight,
      feedback: result.feedbackEntries,
      recommendations: result.recommendations,
      questions,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
