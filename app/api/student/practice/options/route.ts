import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { resolveStudentScope } from "@/lib/curriculum/scope";
import { presetForClass } from "@/lib/curriculum/stage";
import { SELF_SERVE_TYPES } from "@/lib/assessment/generate/blueprint";
import { withCurriculumStorage } from "@/lib/curriculum/errors";

/**
 * What the practice centre can offer this student: their subjects with the
 * published syllabus tree (chapters → topics) and, per topic, how many
 * reviewed self-serve questions exist — so the UI can grey out empty topics
 * instead of failing after a click. Counts only; no question content.
 */
export async function GET() {
  try {
    const user = await requireRole("STUDENT");
    const student = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const scope = await resolveStudentScope(student.id);
    if (!scope.hasProfile || !scope.classLevel) return NextResponse.json({ hasProfile: false, subjects: [] });

    const syllabusIds = scope.syllabusIds;
    const [chapters, counts] = await withCurriculumStorage(() =>
      Promise.all([
        prisma.chapter.findMany({
          where: { syllabusId: { in: syllabusIds } },
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            syllabusId: true,
            topics: { orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true, parentTopicId: true } },
          },
        }),
        prisma.question.groupBy({
          by: ["topicId"],
          where: {
            isArchived: false,
            reviewedVersionId: { not: null },
            reviewedVersion: { type: { in: [...SELF_SERVE_TYPES] } },
            topic: { chapter: { syllabusId: { in: syllabusIds } } },
          },
          _count: { _all: true },
        }),
      ]),
    );
    const perTopic = new Map(counts.map((c) => [c.topicId, c._count._all]));

    return NextResponse.json({
      hasProfile: true,
      classLevel: scope.classLevel,
      stage: scope.stage,
      practiceSetSize: presetForClass(scope.classLevel).practiceSetSize,
      subjects: scope.subjects.map((s) => {
        const subjectChapters = chapters.filter((c) => c.syllabusId === s.syllabusId);
        return {
          subjectId: s.subjectId,
          subjectName: s.subjectName,
          syllabusReady: Boolean(s.syllabusId),
          chapters: subjectChapters.map((c) => {
            const topics = c.topics.map((t) => ({ id: t.id, name: t.name, parentTopicId: t.parentTopicId, questionCount: perTopic.get(t.id) ?? 0 }));
            return { id: c.id, name: c.name, questionCount: topics.reduce((n, t) => n + t.questionCount, 0), topics };
          }),
        };
      }),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
