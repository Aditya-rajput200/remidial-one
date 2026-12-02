import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import type { User } from "@/lib/generated/prisma/client";
import { AttemptStateError } from "@/lib/assessment/errors";
import { assertCanModify, loadOwnedAssessment } from "@/lib/assessment/access";
import { recordAuditLog } from "@/lib/audit/log";
import { createNotification } from "@/lib/notifications/create";

/**
 * Student-initiated re-evaluation of a marked written answer (brief §10,
 * design §B9). Objective answers are scored deterministically, so only items
 * with an educator Evaluation can be re-checked. Flow:
 *   student OPEN → educator ACCEPT (item reopens, result UNDER_REVIEW; the
 *   student keeps seeing the published result) → educator re-finalizes with a
 *   reason (lib/assessment/evaluation.ts) → RESOLVED, result re-published.
 *   …or educator REJECT with an explanation.
 */

export const MAX_REQUESTS_PER_ATTEMPT = 3;

export async function requestReevaluation(userId: string, questionAttemptId: string, reason: string) {
  const qa = await prisma.studentQuestionAttempt.findUnique({
    where: { id: questionAttemptId },
    select: {
      id: true,
      studentAssessmentId: true,
      evaluation: { select: { id: true, status: true } },
      studentAssessment: {
        select: {
          studentId: true,
          student: { select: { userId: true } },
          result: { select: { status: true } },
          assessment: { select: { id: true, title: true, createdById: true, ownerStudentId: true } },
        },
      },
      reevaluationRequests: { where: { status: { in: ["OPEN", "ACCEPTED"] } }, select: { id: true } },
    },
  });
  if (!qa || qa.studentAssessment.student.userId !== userId) throw new ForbiddenError("Answer not found");
  if (qa.studentAssessment.result?.status !== "PUBLISHED") throw new AttemptStateError("You can ask for a re-check once your result is published.");
  if (!qa.evaluation || qa.evaluation.status !== "FINALIZED") {
    throw new AttemptStateError("Only written answers marked by a teacher can be re-checked — the others are marked automatically.");
  }
  if (qa.reevaluationRequests.length) throw new AttemptStateError("A re-check for this answer is already in progress.");
  const count = await prisma.reevaluationRequest.count({ where: { questionAttempt: { studentAssessmentId: qa.studentAssessmentId } } });
  if (count >= MAX_REQUESTS_PER_ATTEMPT) throw new AttemptStateError(`Up to ${MAX_REQUESTS_PER_ATTEMPT} re-checks per test.`);

  const request = await prisma.reevaluationRequest.create({
    data: { questionAttemptId, studentId: qa.studentAssessment.studentId, reason },
  });
  if (!qa.studentAssessment.assessment.ownerStudentId) {
    await createNotification({
      userId: qa.studentAssessment.assessment.createdById,
      type: "REEVALUATION_UPDATE",
      title: "Re-evaluation requested",
      body: `A student asked for a re-check on “${qa.studentAssessment.assessment.title}”.`,
      linkUrl: "/mentor/assessments/reevaluations",
    }).catch(() => undefined);
  }
  return request;
}

export function listMyReevaluations(studentUserId: string) {
  return prisma.reevaluationRequest.findMany({
    where: { student: { userId: studentUserId } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, questionAttemptId: true, status: true, reason: true, resolution: true, createdAt: true, resolvedAt: true },
  });
}

export async function listReevaluationsForEducator(user: Pick<User, "id" | "role">) {
  const moderator = await userHasPermission(user, "assessments.moderate");
  return prisma.reevaluationRequest.findMany({
    where: {
      status: { in: ["OPEN", "ACCEPTED"] },
      ...(moderator ? {} : { questionAttempt: { studentAssessment: { assessment: { createdById: user.id, ownerStudentId: null } } } }),
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      status: true,
      reason: true,
      createdAt: true,
      student: { select: { user: { select: { name: true } } } },
      questionAttempt: {
        select: {
          id: true,
          marksObtained: true,
          studentAssessmentId: true,
          moduleQuestion: { select: { marks: true } },
          question: { select: { text: true } },
          questionVersion: { select: { text: true } },
          studentAssessment: { select: { assessment: { select: { id: true, title: true } } } },
        },
      },
    },
  });
}

export async function decideReevaluation(requestId: string, decision: "ACCEPT" | "REJECT", resolution: string | null, user: Pick<User, "id" | "role">) {
  const req = await prisma.reevaluationRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      status: true,
      questionAttempt: {
        select: {
          id: true,
          evaluation: { select: { id: true } },
          studentAssessment: { select: { id: true, assessmentId: true, student: { select: { userId: true } } } },
        },
      },
    },
  });
  if (!req) throw new ForbiddenError("Request not found");
  const { isModerator } = await loadOwnedAssessment(req.questionAttempt.studentAssessment.assessmentId, user);
  await assertCanModify(isModerator, user);
  if (req.status !== "OPEN") throw new AttemptStateError("This request was already decided.");
  if (decision === "REJECT" && !resolution?.trim()) throw new AttemptStateError("Explain to the student why the mark stands.");

  const now = new Date();
  if (decision === "ACCEPT") {
    await prisma.$transaction([
      prisma.reevaluationRequest.update({ where: { id: requestId }, data: { status: "ACCEPTED" } }),
      prisma.evaluation.update({
        where: { id: req.questionAttempt.evaluation!.id },
        data: { status: "TEACHER_REVIEWED", queueReason: "REEVALUATION" },
      }),
      prisma.assessmentResult.update({ where: { studentAssessmentId: req.questionAttempt.studentAssessment.id }, data: { status: "UNDER_REVIEW" } }),
    ]);
  } else {
    await prisma.reevaluationRequest.update({
      where: { id: requestId },
      data: { status: "REJECTED", resolution: resolution!.trim(), resolvedById: user.id, resolvedAt: now },
    });
  }
  await recordAuditLog({
    actorId: user.id,
    action: decision === "ACCEPT" ? "REEVALUATION_ACCEPTED" : "REEVALUATION_REJECTED",
    resourceType: "ReevaluationRequest",
    resourceId: requestId,
    metadata: { resolution },
  });
  await createNotification({
    userId: req.questionAttempt.studentAssessment.student.userId,
    type: "REEVALUATION_UPDATE",
    title: decision === "ACCEPT" ? "Your answer is being re-checked" : "Re-check reviewed",
    body: decision === "ACCEPT" ? "Your teacher accepted the request and is re-marking the answer." : resolution!.trim(),
    linkUrl: `/student/assessments/${req.questionAttempt.studentAssessment.assessmentId}/result`,
  }).catch(() => undefined);
}
