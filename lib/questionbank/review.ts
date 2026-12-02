import "server-only";
import { prisma } from "@/lib/db/prisma";
import { userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import type { User } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { findExactDuplicates, findNearDuplicates } from "@/lib/questionbank/duplicates";
import { QuestionBankConflictError, QuestionBankValidationError } from "@/lib/questionbank/errors";
import { questionContentHash } from "@/lib/questionbank/hash";
import { canReviewVersion, reviewReadinessProblems } from "@/lib/questionbank/reviewRules";

type Actor = Pick<User, "id" | "role">;

async function loadHead(questionId: string) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: {
      currentVersion: true,
      topic: { select: { id: true, chapter: { select: { syllabusId: true } } } },
    },
  });
  if (!question?.currentVersion) throw new ForbiddenError("Question not found");
  return question;
}

export async function submitForReview(questionId: string, actor: Actor) {
  const question = await loadHead(questionId);
  const isAuthor = question.createdById === actor.id;
  if (!isAuthor && !(await userHasPermission(actor, "questions.review"))) throw new ForbiddenError("Question not found");
  if (question.isArchived) throw new QuestionBankValidationError("This question is retired.");

  const version = question.currentVersion!;
  if (version.reviewStatus === "PENDING_REVIEW") return version;
  if (version.reviewStatus === "APPROVED") throw new QuestionBankValidationError("This version is already approved. Edit the question to create a new version.");

  const problems = reviewReadinessProblems({
    type: version.type,
    topicId: question.topicId,
    topicInSyllabus: Boolean(question.topic?.chapter.syllabusId),
    rubric: version.rubric,
    explanation: version.explanation,
    defaultMarks: Number(version.defaultMarks),
  });
  if (problems.length) throw new QuestionBankValidationError(problems.join(" "));

  const hash = version.contentHash ?? questionContentHash(version);
  const duplicates = await findExactDuplicates(hash, question.id);
  if (duplicates.length) {
    throw new QuestionBankConflictError("An identical question already exists in the bank. Edit this one to make it different, or retire it.", duplicates);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const v = await tx.questionVersion.update({
      where: { id: version.id },
      data: { reviewStatus: "PENDING_REVIEW", submittedAt: new Date(), contentHash: hash },
    });
    await tx.questionReviewEvent.create({
      data: { questionVersionId: version.id, actorId: actor.id, fromStatus: version.reviewStatus, toStatus: "PENDING_REVIEW" },
    });
    return v;
  });
  await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.QUESTION_SUBMITTED_FOR_REVIEW, resourceType: "Question", resourceId: question.id, metadata: { versionId: version.id, versionNo: version.versionNo } });
  return updated;
}

/** Author pulls a pending version back to DRAFT to keep editing. */
export async function withdrawFromReview(questionId: string, actor: Actor) {
  const question = await loadHead(questionId);
  if (question.createdById !== actor.id) throw new ForbiddenError("Question not found");
  const version = question.currentVersion!;
  if (version.reviewStatus !== "PENDING_REVIEW") return version;
  return prisma.$transaction(async (tx) => {
    const v = await tx.questionVersion.update({ where: { id: version.id }, data: { reviewStatus: "DRAFT", submittedAt: null } });
    await tx.questionReviewEvent.create({ data: { questionVersionId: version.id, actorId: actor.id, fromStatus: "PENDING_REVIEW", toStatus: "DRAFT", note: "Withdrawn by author" } });
    return v;
  });
}

export async function decideReview(
  versionId: string,
  decision: "APPROVE" | "REQUEST_CHANGES",
  note: string | null,
  reviewer: Actor,
) {
  if (!(await userHasPermission(reviewer, "questions.review"))) throw new ForbiddenError("Missing permission: questions.review");
  const version = await prisma.questionVersion.findUnique({
    where: { id: versionId },
    include: { question: { select: { id: true, createdById: true, isArchived: true, reviewedVersionId: true } } },
  });
  if (!version) throw new ForbiddenError("Question not found");
  if (!canReviewVersion(reviewer.id, [version.createdById, version.question.createdById])) {
    throw new ForbiddenError("You can't review a question you wrote. Another reviewer has to decide on it.");
  }
  if (version.reviewStatus !== "PENDING_REVIEW") throw new QuestionBankValidationError("This version isn't waiting for review any more.");
  if (decision === "REQUEST_CHANGES" && !note?.trim()) throw new QuestionBankValidationError("Tell the author what to change.");

  const now = new Date();
  const toStatus = decision === "APPROVE" ? "APPROVED" : "NEEDS_CHANGES";
  const result = await prisma.$transaction(async (tx) => {
    const v = await tx.questionVersion.update({
      where: { id: versionId },
      data: { reviewStatus: toStatus, reviewedById: reviewer.id, reviewedAt: now, reviewNote: note?.trim() || null },
    });
    await tx.questionReviewEvent.create({
      data: { questionVersionId: versionId, actorId: reviewer.id, fromStatus: "PENDING_REVIEW", toStatus, note: note?.trim() || null },
    });
    if (decision === "APPROVE") {
      await tx.question.update({ where: { id: version.question.id }, data: { reviewedVersionId: versionId } });
    }
    return v;
  });
  await recordAuditLog({
    actorId: reviewer.id,
    action: decision === "APPROVE" ? AUDIT_ACTIONS.QUESTION_REVIEW_APPROVED : AUDIT_ACTIONS.QUESTION_REVIEW_CHANGES_REQUESTED,
    resourceType: "Question",
    resourceId: version.question.id,
    metadata: { versionId, versionNo: version.versionNo, previousReviewedVersionId: version.question.reviewedVersionId },
  });
  await createNotification({
    userId: version.createdById,
    type: "QUESTION_REVIEWED",
    title: decision === "APPROVE" ? "Your question was approved" : "Changes requested on your question",
    body: decision === "APPROVE" ? `“${version.text.slice(0, 80)}” can now be used in student practice.` : (note?.trim() ?? ""),
    linkUrl: "/mentor/assessments/question-bank",
  }).catch(() => undefined);
  return result;
}

/** The reviewer's queue: oldest submissions first, with placement, the last approved version (for a diff) and near-duplicate hints. */
export async function listReviewQueue(reviewer: Actor, options: { status?: "PENDING_REVIEW" | "NEEDS_CHANGES"; limit?: number } = {}) {
  if (!(await userHasPermission(reviewer, "questions.review"))) throw new ForbiddenError("Missing permission: questions.review");
  const versions = await prisma.questionVersion.findMany({
    where: { reviewStatus: options.status ?? "PENDING_REVIEW", question: { isArchived: false } },
    orderBy: { submittedAt: "asc" },
    take: options.limit ?? 50,
    include: {
      createdBy: { select: { id: true, name: true } },
      objectives: { include: { objective: { select: { id: true, code: true, statement: true } } } },
      question: {
        select: {
          id: true,
          createdById: true,
          subjectId: true,
          subject: { select: { name: true } },
          chapter: { select: { name: true, syllabus: { select: { classLevel: true, board: { select: { code: true } } } } } },
          topic: { select: { name: true } },
          reviewedVersion: true,
        },
      },
    },
  });

  return Promise.all(
    versions.map(async (v) => ({
      version: v,
      canDecide: canReviewVersion(reviewer.id, [v.createdById, v.question.createdById]),
      nearDuplicates: await findNearDuplicates(v.text, { subjectId: v.question.subjectId, excludeQuestionId: v.question.id }),
    })),
  );
}

export function listVersionHistory(questionId: string) {
  return prisma.questionVersion.findMany({
    where: { questionId },
    orderBy: { versionNo: "desc" },
    include: {
      createdBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      reviewEvents: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } },
      _count: { select: { moduleQuestions: true, questionAttempts: true } },
    },
  });
}
