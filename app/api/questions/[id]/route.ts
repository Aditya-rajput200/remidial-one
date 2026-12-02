import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { updateQuestionSchema } from "@/lib/validation/question";
import { toTeacherQuestionDto } from "@/lib/assessment/dto";
import { questionContentSchemas } from "@/lib/validation/question";
import { updateQuestion } from "@/lib/questionbank/versioning";
import { listVersionHistory } from "@/lib/questionbank/review";

async function loadOwnedQuestion(id: string, userId: string, canReadAny: boolean) {
  const question = await prisma.question.findUnique({ where: { id } });
  if (!question || (!canReadAny && question.createdById !== userId)) {
    throw new ForbiddenError("Question not found");
  }
  return question;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const canReadAny = (await userHasPermission(user, "assessments.read")) || (await userHasPermission(user, "questions.review"));
    const question = await loadOwnedQuestion(id, user.id, canReadAny);
    const [currentVersion, versions] = await Promise.all([
      question.currentVersionId
        ? prisma.questionVersion.findUnique({
            where: { id: question.currentVersionId },
            include: { objectives: { include: { objective: { select: { id: true, code: true, statement: true, topicId: true } } } } },
          })
        : null,
      listVersionHistory(id),
    ]);
    return NextResponse.json({ question: toTeacherQuestionDto(question), currentVersion, versions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const canReadAny = await userHasPermission(user, "assessments.moderate");
    const existing = await loadOwnedQuestion(id, user.id, canReadAny);
    const body = updateQuestionSchema.parse(await request.json());

    // A type change without new content, or content without a type, must
    // still validate as a pair against what's stored.
    if (body.content !== undefined || body.type !== undefined) {
      const type = (body.type ?? existing.type) as keyof typeof questionContentSchemas;
      questionContentSchemas[type].parse(body.content ?? existing.content);
    }

    // No scoring lock any more: live tests and attempts are pinned to a
    // QuestionVersion, so an edit forks a new version instead of rewriting
    // what students already saw (lib/questionbank/versioning.ts).
    const { isArchived, ...patch } = body;
    const { question, forkedVersion } = await updateQuestion(
      id,
      { ...patch, ...(isArchived !== undefined && patch.status === undefined ? { status: isArchived ? "ARCHIVED" : "DRAFT" } : {}) },
      user,
    );

    return NextResponse.json({ question: toTeacherQuestionDto(question), forkedVersion });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Soft-delete only — a question already used in a published assessment must never disappear out from under existing attempts. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const canModerateAny = await userHasPermission(user, "assessments.moderate");
    await loadOwnedQuestion(id, user.id, canModerateAny);

    const question = await prisma.question.update({ where: { id }, data: { isArchived: true, status: "ARCHIVED" } });
    return NextResponse.json({ question: toTeacherQuestionDto(question) });
  } catch (error) {
    return errorResponse(error);
  }
}
