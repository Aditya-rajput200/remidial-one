import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { createQuestionSchema, questionSearchSchema } from "@/lib/validation/question";
import { toTeacherQuestionDto } from "@/lib/assessment/dto";
import { createQuestionWithVersion } from "@/lib/questionbank/versioning";
import { findExactDuplicates, findNearDuplicates } from "@/lib/questionbank/duplicates";
import { questionContentHash } from "@/lib/questionbank/hash";
import type { Prisma } from "@/lib/generated/prisma/client";

/** Question bank search/list — a mentor sees only their own bank; assessments.read (admin) can see everyone's. */
export async function GET(request: NextRequest) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const params = questionSearchSchema.parse(Object.fromEntries(request.nextUrl.searchParams));

    const canReadAny = await userHasPermission(user, "assessments.read");

    const where: Prisma.QuestionWhereInput = {
      ...(canReadAny ? {} : { createdById: user.id }),
      ...(params.q ? { text: { contains: params.q, mode: "insensitive" } } : {}),
      ...(params.subjectId ? { subjectId: params.subjectId } : {}),
      ...(params.chapterId ? { chapterId: params.chapterId } : {}),
      ...(params.topicId ? { topicId: params.topicId } : {}),
      ...(params.type ? { type: params.type } : {}),
      ...(params.difficulty ? { difficulty: params.difficulty } : {}),
      ...(params.skill ? { skills: { has: params.skill } } : {}),
      ...(params.cognitiveLevel ? { cognitiveLevel: params.cognitiveLevel } : {}),
      ...(params.difficultyLevel ? { difficultyLevel: params.difficultyLevel } : {}),
      ...(params.reviewStatus ? { currentVersion: { reviewStatus: params.reviewStatus } } : {}),
      status: params.status ?? { not: "ARCHIVED" },
      isArchived: false,
    };

    const [questions, total] = await prisma.$transaction([
      prisma.question.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: params.limit,
        skip: params.offset,
        include: {
          currentVersion: { select: { id: true, versionNo: true, reviewStatus: true, reviewNote: true } },
          reviewedVersion: { select: { id: true, versionNo: true } },
        },
      }),
      prisma.question.count({ where }),
    ]);

    return NextResponse.json({
      questions: questions.map(({ currentVersion, reviewedVersion, ...q }) => ({
        ...toTeacherQuestionDto(q),
        version: currentVersion,
        reviewedVersion,
      })),
      total,
      limit: params.limit,
      offset: params.offset,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const body = createQuestionSchema.parse(await request.json());

    // Duplicates are advisory at creation (the author may be mid-thought);
    // exact ones block later, at submit-for-review.
    const [exact, near] = await Promise.all([
      findExactDuplicates(questionContentHash({ type: body.type, text: body.text, content: body.content })),
      findNearDuplicates(body.text, { subjectId: body.subjectId }),
    ]);

    const question = await createQuestionWithVersion({ ...body, source: "MANUAL" }, user);
    return NextResponse.json({ question: toTeacherQuestionDto(question), duplicates: { exact, near } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
