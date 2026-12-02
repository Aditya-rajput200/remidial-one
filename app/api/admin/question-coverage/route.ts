import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { legacyToLevel } from "@/lib/questionbank/difficulty";
import { observedDifficultyLevel } from "@/lib/questionbank/quality";

/**
 * Content-team dashboard for one syllabus: reviewed-question coverage per
 * topic × difficulty (where the generator will run short), questions whose
 * observed difficulty disagrees with the authored level by ≥ 2 (≥ 30
 * attempts), generated-set completion (last 30 days) and the marking backlog.
 * Needs curriculum.manage, questions.review or assessments.read.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const allowed =
      (await userHasPermission(user, "curriculum.manage")) ||
      (await userHasPermission(user, "questions.review")) ||
      (await userHasPermission(user, "assessments.read"));
    if (!allowed) throw new ForbiddenError("Not allowed");
    const syllabusId = request.nextUrl.searchParams.get("syllabusId");

    const [completion, pendingEvaluations, openRechecks] = await Promise.all([
      prisma.studentAssessment.groupBy({
        by: ["status"],
        where: { assessment: { ownerStudentId: { not: null } }, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
        _count: { _all: true },
      }),
      prisma.evaluation.count({ where: { status: { not: "FINALIZED" } } }),
      prisma.reevaluationRequest.count({ where: { status: { in: ["OPEN", "ACCEPTED"] } } }),
    ]);
    const completionByStatus = Object.fromEntries(completion.map((c) => [c.status, c._count._all]));

    if (!syllabusId) {
      return NextResponse.json({ completion: completionByStatus, pendingEvaluations, openRechecks, topics: [], flagged: [] });
    }

    const topics = await prisma.topic.findMany({
      where: { chapter: { syllabusId } },
      orderBy: [{ chapter: { order: "asc" } }, { order: "asc" }],
      select: { id: true, name: true, parentTopicId: true, chapter: { select: { name: true } } },
    });
    const questions = await prisma.question.findMany({
      where: { topicId: { in: topics.map((t) => t.id) }, isArchived: false },
      select: {
        id: true,
        text: true,
        topicId: true,
        difficulty: true,
        reviewedVersion: { select: { difficultyLevel: true } },
        currentVersion: { select: { reviewStatus: true } },
        metric: { select: { timesAttempted: true, timesCorrect: true } },
      },
    });

    const coverage = topics.map((t) => {
      const mine = questions.filter((q) => q.topicId === t.id);
      const byLevel = [1, 2, 3, 4, 5].map((l) => mine.filter((q) => q.reviewedVersion?.difficultyLevel === l).length);
      return {
        topicId: t.id,
        topicName: t.name,
        chapterName: t.chapter.name,
        isSubtopic: Boolean(t.parentTopicId),
        reviewedByLevel: byLevel,
        reviewed: byLevel.reduce((a, b) => a + b, 0),
        inReview: mine.filter((q) => q.currentVersion?.reviewStatus === "PENDING_REVIEW").length,
        unreviewed: mine.filter((q) => !q.reviewedVersion).length,
      };
    });

    const flagged = questions
      .filter((q) => (q.metric?.timesAttempted ?? 0) >= 30)
      .map((q) => {
        const pValue = q.metric!.timesCorrect / q.metric!.timesAttempted;
        const authored = q.reviewedVersion?.difficultyLevel ?? legacyToLevel(q.difficulty);
        return {
          questionId: q.id,
          text: q.text.slice(0, 140),
          authored,
          observed: observedDifficultyLevel(pValue),
          pValue: Math.round(pValue * 100) / 100,
          attempts: q.metric!.timesAttempted,
        };
      })
      .filter((q) => Math.abs(q.authored - q.observed) >= 2)
      .sort((a, b) => Math.abs(b.authored - b.observed) - Math.abs(a.authored - a.observed))
      .slice(0, 50);

    return NextResponse.json({ completion: completionByStatus, pendingEvaluations, openRechecks, topics: coverage, flagged });
  } catch (error) {
    return errorResponse(error);
  }
}
