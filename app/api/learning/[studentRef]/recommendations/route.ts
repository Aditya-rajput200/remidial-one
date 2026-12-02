import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { resolveLearningAccess } from "@/lib/learning/access";
import { recordAuditLog } from "@/lib/audit/log";
import { createNotification } from "@/lib/notifications/create";

const bodySchema = z.object({ content: z.string().trim().min(5, "Write a short suggestion").max(500) });

/**
 * A mentor (or staff) leaves a revision suggestion for a student — shown on
 * the student's and parent's learning views. Never changes scores or mastery.
 */
export async function POST(request: Request, { params }: { params: Promise<{ studentRef: string }> }) {
  try {
    const user = await requireUser();
    const { studentRef } = await params;
    const { studentId, as } = await resolveLearningAccess(user, studentRef);
    if (as !== "MENTOR" && as !== "STAFF") throw new ForbiddenError("Only the student's teacher can add suggestions");
    const { content } = bodySchema.parse(await request.json());
    const rec = await prisma.recommendation.create({ data: { studentId, content, source: "TEACHER", authorId: user.id } });
    await recordAuditLog({ actorId: user.id, action: "LEARNING_RECOMMENDATION_ADDED", resourceType: "StudentProfile", resourceId: studentId });
    const student = await prisma.studentProfile.findUnique({ where: { id: studentId }, select: { userId: true } });
    if (student) {
      await createNotification({
        userId: student.userId,
        type: "GENERAL",
        title: "Your teacher suggested something to revise",
        body: content,
        linkUrl: "/student/dashboard",
      }).catch(() => undefined);
    }
    return NextResponse.json({ recommendation: { id: rec.id } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
