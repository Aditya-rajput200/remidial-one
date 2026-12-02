import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { effectiveQuestion } from "@/lib/assessment/questionView";

/**
 * Saved questions for later revision. A bookmark can only be made from one
 * of the student's own *finished* attempts (submitted, result published) —
 * that is what makes it safe to show the answer and explanation in the list.
 * The list shows the exact version the student answered.
 */
const bodySchema = z.object({ questionAttemptId: z.string().min(1), note: z.string().trim().max(300).optional() });

async function studentId(userId: string) {
  const s = await prisma.studentProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!s) throw new ForbiddenError("Student not found");
  return s.id;
}

export async function GET() {
  try {
    const user = await requireRole("STUDENT");
    const sid = await studentId(user.id);
    const rows = await prisma.questionBookmark.findMany({ where: { studentId: sid }, orderBy: { createdAt: "desc" }, take: 200 });
    const attempts = await prisma.studentQuestionAttempt.findMany({
      where: { id: { in: rows.flatMap((r) => (r.questionAttemptId ? [r.questionAttemptId] : [])) }, studentAssessment: { studentId: sid } },
      include: { question: true, questionVersion: true, answer: { select: { response: true } } },
    });
    const byId = new Map(attempts.map((a) => [a.id, a]));
    return NextResponse.json({
      bookmarks: rows.flatMap((r) => {
        const qa = r.questionAttemptId ? byId.get(r.questionAttemptId) : undefined;
        if (!qa) return [];
        const q = effectiveQuestion(qa.question, qa.questionVersion);
        return [
          {
            questionId: r.questionId,
            createdAt: r.createdAt,
            note: r.note,
            question: { type: q.type, text: q.text, content: q.content, explanation: q.explanation, workedSolution: q.workedSolution, passage: q.passage },
            yourAnswer: qa.answer?.response ?? null,
            isCorrect: qa.isCorrect,
          },
        ];
      }),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRole("STUDENT");
    const sid = await studentId(user.id);
    const body = bodySchema.parse(await request.json());
    const qa = await prisma.studentQuestionAttempt.findUnique({
      where: { id: body.questionAttemptId },
      select: { questionId: true, studentAssessment: { select: { studentId: true, result: { select: { status: true } } } } },
    });
    if (!qa || qa.studentAssessment.studentId !== sid) throw new ForbiddenError("Question not found");
    if (qa.studentAssessment.result?.status !== "PUBLISHED") throw new ForbiddenError("You can save questions once the result is out.");
    await prisma.questionBookmark.upsert({
      where: { studentId_questionId: { studentId: sid, questionId: qa.questionId } },
      update: { questionAttemptId: body.questionAttemptId, note: body.note },
      create: { studentId: sid, questionId: qa.questionId, questionAttemptId: body.questionAttemptId, note: body.note },
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireRole("STUDENT");
    const sid = await studentId(user.id);
    const questionId = request.nextUrl.searchParams.get("questionId");
    if (!questionId) return NextResponse.json({ error: "questionId is required" }, { status: 400 });
    await prisma.questionBookmark.deleteMany({ where: { studentId: sid, questionId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
