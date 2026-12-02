import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { toTeacherQuestionDto } from "@/lib/assessment/dto";
import { createQuestionWithVersion } from "@/lib/questionbank/versioning";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const canReadAny = await userHasPermission(user, "assessments.read");

    const source = await prisma.question.findUnique({
      where: { id },
      include: { currentVersion: { include: { objectives: { select: { objectiveId: true } } } } },
    });
    if (!source || (!canReadAny && source.createdById !== user.id)) {
      throw new ForbiddenError("Question not found");
    }

    const v = source.currentVersion;
    // The copy keeps everything (incl. rubric/scheme) but starts its own
    // history: version 1, DRAFT, unreviewed, owned by the copier.
    const duplicate = await createQuestionWithVersion(
      {
        subjectId: source.subjectId,
        chapterId: source.chapterId,
        topicId: source.topicId,
        subtopic: source.subtopic,
        purpose: source.purpose,
        tags: source.tags,
        status: "DRAFT",
        source: "MANUAL",
        type: source.type,
        text: `${source.text} (copy)`,
        content: source.content,
        media: source.media,
        hint: source.hint,
        explanation: source.explanation,
        workedSolution: v?.workedSolution ?? null,
        rubric: v?.rubric ?? null,
        markingScheme: v?.markingScheme ?? null,
        difficultyLevel: source.difficultyLevel,
        cognitiveLevel: source.cognitiveLevel,
        skills: source.skills,
        estimatedTimeSeconds: source.estimatedTimeSeconds,
        defaultMarks: Number(source.defaultMarks),
        defaultNegativeMarks: Number(source.defaultNegativeMarks),
        objectiveIds: v?.objectives.map((o) => o.objectiveId) ?? [],
        passageTitle: v?.passageTitle ?? null,
        passage: v?.passage ?? null,
        isPYQ: v?.isPYQ ?? false,
        sourceRef: v?.sourceRef ?? null,
      },
      user,
    );

    return NextResponse.json({ question: toTeacherQuestionDto(duplicate) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
