import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { AttemptStateError } from "@/lib/assessment/errors";
import { answerResponseSchemas, rubricSchema, type QuestionTypeKey } from "@/lib/validation/question";
import { scoreAnswer, isSubjectiveType } from "@/lib/assessment/scoring";
import { toStudentQuestionDto, randomizeOptionOrder, scrambleSequenceItems } from "@/lib/assessment/dto";
import { effectiveNegativeMarks, effectiveQuestion } from "@/lib/assessment/questionView";
import { seededShuffle } from "@/lib/assessment/shuffle";
import { computeResultMetrics, type EnrichedAttempt } from "@/lib/assessment/analytics/metrics";
import { persistResultMetrics, recomputeAssessmentMetric, recomputeQuestionMetric } from "@/lib/assessment/analytics/persist";
import { recomputeEvaluationStatus } from "@/lib/assessment/lifecycle";
import { publishResult } from "@/lib/assessment/publish";
import { stageForClass } from "@/lib/curriculum/stage";
import type { SubmissionReason } from "@/lib/generated/prisma/client";

/** Loads an attempt and asserts it belongs to `userId`'s StudentProfile. */
async function loadOwnAttemptFull(attemptId: string, userId: string) {
  const attempt = await prisma.studentAssessment.findUnique({
    where: { id: attemptId },
    include: {
      student: { select: { userId: true } },
      assessment: true,
      moduleAttempts: true,
    },
  });
  if (!attempt || attempt.student.userId !== userId) throw new ForbiddenError("Attempt not found");
  return attempt;
}

export async function startOrResumeAttempt(assessmentId: string, userId: string) {
  const studentProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId } });

  const assignment = await prisma.assessmentAssignment.findUnique({
    where: { assessmentId_studentId: { assessmentId, studentId: studentProfile.id } },
  });
  if (!assignment) throw new ForbiddenError("You are not assigned to this assessment");

  const assessment = await prisma.assessment.findUniqueOrThrow({ where: { id: assessmentId } });
  if (assessment.status !== "LIVE") throw new AttemptStateError("This assessment is not currently live");

  const now = new Date();
  if (assessment.startAt && now < assessment.startAt) throw new AttemptStateError("This assessment has not started yet");
  if (assessment.endAt && now > assessment.endAt) throw new AttemptStateError("This assessment's window has ended");

  const inProgress = await prisma.studentAssessment.findFirst({
    where: { assessmentId, studentId: studentProfile.id, status: "IN_PROGRESS" },
  });
  if (inProgress) return inProgress;

  const attemptCount = await prisma.studentAssessment.count({ where: { assessmentId, studentId: studentProfile.id } });
  if (attemptCount >= assessment.attemptLimit) throw new AttemptStateError("You have used all allowed attempts for this assessment");

  const modules = await prisma.assessmentModule.findMany({
    where: { assessmentId },
    include: { questions: { include: { question: { select: { currentVersionId: true } } } } },
  });

  const serverExpiresAt = new Date(now.getTime() + assessment.durationMinutes * 60_000);

  const attempt = await prisma.studentAssessment.create({
    data: {
      assessmentId,
      studentId: studentProfile.id,
      attemptNumber: attemptCount + 1,
      status: "IN_PROGRESS",
      startedAt: now,
      serverExpiresAt,
      moduleAttempts: { create: modules.map((m) => ({ moduleId: m.id, startedAt: now })) },
      questionAttempts: {
        // Each attempt records the exact question version it is shown and
        // scored against: the test's pin (set at publish), else the current one.
        create: modules.flatMap((m) =>
          m.questions.map((mq) => ({
            moduleQuestionId: mq.id,
            questionId: mq.questionId,
            questionVersionId: mq.questionVersionId ?? mq.question.currentVersionId,
          })),
        ),
      },
      events: { create: { assessmentId, actorId: userId, type: "TEST_STARTED" } },
    },
  });

  return attempt;
}

export async function getTakePayload(attemptId: string, userId: string) {
  const attempt = await loadOwnAttemptFull(attemptId, userId);

  if (attempt.status === "IN_PROGRESS" && attempt.serverExpiresAt && new Date() > attempt.serverExpiresAt) {
    await submitAttempt(attemptId, "TIME_EXPIRED");
    return getTakePayload(attemptId, userId);
  }

  const modules = await prisma.assessmentModule.findMany({
    where: { assessmentId: attempt.assessmentId },
    orderBy: { order: "asc" },
    include: {
      questions: {
        orderBy: { order: "asc" },
        include: {
          question: true,
          questionAttempts: {
            where: { studentAssessmentId: attemptId },
            include: { answer: { include: { attachments: true } }, questionVersion: true },
          },
        },
      },
    },
  });

  const orderedModules = modules.map((m) => {
    const questions = attempt.assessment.randomizeQuestions ? seededShuffle(m.questions, `${attemptId}:${m.id}`) : m.questions;
    return {
      id: m.id,
      name: m.name,
      description: m.description,
      instructions: m.instructions,
      timeLimitMinutes: m.timeLimitMinutes,
      questions: questions.map((mq) => {
        const qa = mq.questionAttempts[0];
        const dto = toStudentQuestionDto(effectiveQuestion(mq.question, qa?.questionVersion));
        const optionOrdered = attempt.assessment.randomizeOptions
          ? randomizeOptionOrder(dto.content, `${attemptId}:${mq.id}`, seededShuffle)
          : dto.content;
        const content = dto.type === "SEQUENCE" ? scrambleSequenceItems(optionOrdered, `${attemptId}:${mq.id}`, seededShuffle) : optionOrdered;
        return {
          moduleQuestionId: mq.id,
          marks: Number(mq.marks),
          negativeMarks: effectiveNegativeMarks(Number(mq.negativeMarks), attempt.assessment.negativeMarkingEnabled),
          question: { ...dto, content },
          state: qa?.state ?? "NOT_VISITED",
          response: qa?.answer?.response ?? null,
          attachments: qa?.answer?.attachments ?? [],
          // Practice mode: a checked item stays locked and shows its feedback after a reload.
          committed: Boolean(qa?.committedAt),
          reveal:
            attempt.assessment.mode === "PRACTICE" && qa?.committedAt
              ? toPracticeReveal(effectiveQuestion(mq.question, qa.questionVersion), qa.isCorrect, qa.marksObtained === null ? null : Number(qa.marksObtained))
              : null,
          saveSeq: qa?.answer?.seq ?? 0,
        };
      }),
    };
  });

  return {
    attempt: {
      id: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      serverExpiresAt: attempt.serverExpiresAt,
    },
    assessment: {
      id: attempt.assessment.id,
      title: attempt.assessment.title,
      instructions: attempt.assessment.instructions,
      durationMinutes: attempt.assessment.durationMinutes,
      freeNavigation: attempt.assessment.freeNavigation,
      calculatorAllowed: attempt.assessment.calculatorAllowed,
      negativeMarkingEnabled: attempt.assessment.negativeMarkingEnabled,
      mode: attempt.assessment.mode,
      kind: attempt.assessment.kind,
      selfGenerated: Boolean(attempt.assessment.ownerStudentId),
      // Phase 6: the player adapts its layout to the student's class group.
      stage: await studentStage(attempt.studentId),
    },
    modules: orderedModules,
  };
}

async function studentStage(studentId: string) {
  const profile = await prisma.studentAcademicProfile.findUnique({ where: { studentId }, select: { classLevel: true } }).catch(() => null);
  return profile ? stageForClass(profile.classLevel) : null;
}

/**
 * Practice-mode feedback for one committed item: the full key and the
 * explanations. Only ever built for an item whose answer is already locked
 * (committedAt set), so it can't be used to peek before answering.
 */
function toPracticeReveal(
  question: { type: string; content: unknown; explanation: string | null; workedSolution: string | null; hint: string | null },
  isCorrect: boolean | null,
  marksObtained: number | null,
) {
  return {
    isCorrect,
    marksObtained,
    correctContent: question.content,
    explanation: question.explanation,
    workedSolution: question.workedSolution,
  };
}

/**
 * PRACTICE mode: lock one answered item, score it now and return its
 * feedback. Locked items reject further autosaves, so the reveal can't be
 * used to change an answer. Submitting later re-scores from the same saved
 * answers, so the final result matches what was shown here.
 */
export async function commitPracticeItem(attemptId: string, moduleQuestionId: string, userId: string) {
  const attempt = await assertInProgressAndNotExpired(attemptId, userId);
  if (attempt.assessment.mode !== "PRACTICE") throw new AttemptStateError("Answers are revealed after you submit this test.");

  const qa = await prisma.studentQuestionAttempt.findUnique({
    where: { studentAssessmentId_moduleQuestionId: { studentAssessmentId: attemptId, moduleQuestionId } },
    include: { question: true, questionVersion: true, moduleQuestion: true, answer: true },
  });
  if (!qa) throw new ForbiddenError("Question not found in this attempt");
  const shown = effectiveQuestion(qa.question, qa.questionVersion);
  if (qa.committedAt) return toPracticeReveal(shown, qa.isCorrect, qa.marksObtained === null ? null : Number(qa.marksObtained));
  if (!qa.answer) throw new AttemptStateError("Answer the question first.");
  const type = shown.type as QuestionTypeKey;
  if (isSubjectiveType(type)) throw new AttemptStateError("Written answers are checked by your teacher, not instantly.");

  const scored = scoreAnswer(
    type,
    shown.content,
    qa.answer.response,
    Number(qa.moduleQuestion.marks),
    effectiveNegativeMarks(Number(qa.moduleQuestion.negativeMarks), attempt.assessment.negativeMarkingEnabled),
    shown.markingScheme,
  );
  // Conditional update: two quick taps can't commit (and score) twice.
  const now = new Date();
  const claimed = await prisma.studentQuestionAttempt.updateMany({
    where: { id: qa.id, committedAt: null },
    data: { committedAt: now, isCorrect: scored.isCorrect, marksObtained: scored.marksObtained },
  });
  if (claimed.count === 0) {
    const fresh = await prisma.studentQuestionAttempt.findUniqueOrThrow({ where: { id: qa.id } });
    return toPracticeReveal(shown, fresh.isCorrect, fresh.marksObtained === null ? null : Number(fresh.marksObtained));
  }
  return toPracticeReveal(shown, scored.isCorrect, scored.marksObtained);
}

/**
 * Late-save grace: an autosave that left the browser just before the deadline
 * can arrive a few seconds after it. Accept saves up to this long past the
 * server deadline (never past submission). Everything else stays strict.
 */
export const AUTOSAVE_GRACE_MS = 15_000;

async function assertInProgressAndNotExpired(attemptId: string, userId: string, graceMs = 0) {
  const attempt = await loadOwnAttemptFull(attemptId, userId);
  if (attempt.status !== "IN_PROGRESS") throw new AttemptStateError("This attempt is no longer in progress");
  if (attempt.serverExpiresAt && Date.now() > attempt.serverExpiresAt.getTime() + graceMs) {
    await submitAttempt(attemptId, "TIME_EXPIRED");
    throw new AttemptStateError("Time is up — this attempt has been submitted");
  }
  return attempt;
}

export async function visitQuestion(attemptId: string, moduleQuestionId: string, userId: string) {
  await assertInProgressAndNotExpired(attemptId, userId);

  const qa = await prisma.studentQuestionAttempt.findUniqueOrThrow({
    where: { studentAssessmentId_moduleQuestionId: { studentAssessmentId: attemptId, moduleQuestionId } },
  });

  const nextState = qa.state === "NOT_VISITED" ? "VISITED" : qa.state;
  return prisma.studentQuestionAttempt.update({
    where: { id: qa.id },
    data: { state: nextState, visitCount: { increment: 1 } },
  });
}

export async function autosaveAnswer(attemptId: string, moduleQuestionId: string, rawResponse: unknown, userId: string, seq?: number) {
  await assertInProgressAndNotExpired(attemptId, userId, AUTOSAVE_GRACE_MS);

  const qa = await prisma.studentQuestionAttempt.findUnique({
    where: { studentAssessmentId_moduleQuestionId: { studentAssessmentId: attemptId, moduleQuestionId } },
    include: {
      question: { select: { type: true } },
      questionVersion: { select: { type: true } },
      answer: true,
      studentAssessment: { select: { assessmentId: true } },
    },
  });
  if (!qa) throw new ForbiddenError("Question not found in this attempt");
  if (qa.committedAt) throw new AttemptStateError("You've already checked this answer, so it's locked.");

  // "Clear response": an empty payload removes the saved answer (unless a
  // newer save already superseded this request).
  if (rawResponse === null || (typeof rawResponse === "object" && Object.keys(rawResponse as object).length === 0)) {
    if (qa.answer && (seq === undefined || qa.answer.seq < seq)) {
      await prisma.studentAnswer.delete({ where: { id: qa.answer.id } });
      await prisma.studentQuestionAttempt.update({
        where: { id: qa.id },
        data: { state: qa.state === "ANSWERED_MARKED" ? "MARKED_FOR_REVIEW" : "VISITED" },
      });
    }
    return { ok: true, stale: false, autosavedAt: new Date(), seq: seq ?? 0, cleared: true };
  }

  const type = (qa.questionVersion?.type ?? qa.question.type) as QuestionTypeKey;
  const response = answerResponseSchemas[type].parse(rawResponse);
  const now = new Date();
  const isFirstAnswer = !qa.answer;

  if (seq !== undefined && qa.answer) {
    // Only a newer save may overwrite: an out-of-order retry of an older
    // answer is acknowledged but ignored (it must not undo the newer one).
    const updated = await prisma.studentAnswer.updateMany({
      where: { questionAttemptId: qa.id, seq: { lt: seq } },
      data: { response, seq, autosavedAt: now },
    });
    if (updated.count === 0) return { ok: true, stale: true, autosavedAt: qa.answer.autosavedAt, seq: qa.answer.seq };
  } else {
    await prisma.studentAnswer.upsert({
      where: { questionAttemptId: qa.id },
      update: { response, autosavedAt: now, ...(seq !== undefined ? { seq } : {}) },
      create: { questionAttemptId: qa.id, response, autosavedAt: now, seq: seq ?? 0 },
    });
  }

  const nextState = qa.state === "MARKED_FOR_REVIEW" || qa.state === "ANSWERED_MARKED" ? "ANSWERED_MARKED" : "ANSWERED";
  await prisma.studentQuestionAttempt.update({
    where: { id: qa.id },
    data: {
      state: nextState,
      firstAnsweredAt: qa.firstAnsweredAt ?? now,
      lastAnsweredAt: now,
      changeCount: isFirstAnswer ? qa.changeCount : { increment: 1 },
    },
  });

  await prisma.assessmentEvent.create({
    data: {
      assessmentId: qa.studentAssessment.assessmentId,
      studentAssessmentId: attemptId,
      actorId: userId,
      type: isFirstAnswer ? "ANSWER_SAVED" : "ANSWER_CHANGED",
      payload: { moduleQuestionId },
    },
  });

  return { ok: true, stale: false, autosavedAt: now, seq: seq ?? 0 };
}

export async function markForReview(attemptId: string, moduleQuestionId: string, marked: boolean, userId: string) {
  await assertInProgressAndNotExpired(attemptId, userId);

  const qa = await prisma.studentQuestionAttempt.findUniqueOrThrow({
    where: { studentAssessmentId_moduleQuestionId: { studentAssessmentId: attemptId, moduleQuestionId } },
  });

  const hasAnswer = qa.state === "ANSWERED" || qa.state === "ANSWERED_MARKED";
  const nextState = marked
    ? hasAnswer
      ? "ANSWERED_MARKED"
      : "MARKED_FOR_REVIEW"
    : hasAnswer
      ? "ANSWERED"
      : "VISITED";

  return prisma.studentQuestionAttempt.update({ where: { id: qa.id }, data: { state: nextState } });
}

export async function submitAttempt(attemptId: string, reason: SubmissionReason) {
  const attempt = await prisma.studentAssessment.findUniqueOrThrow({
    where: { id: attemptId },
    include: {
      assessment: { select: { id: true, subjectId: true, negativeMarkingEnabled: true, ownerStudentId: true } },
      student: { select: { id: true, userId: true } },
      questionAttempts: {
        include: { moduleQuestion: true, question: true, questionVersion: true, answer: true },
      },
    },
  });

  if (attempt.status === "SUBMITTED" || attempt.status === "AUTO_SUBMITTED") {
    const existingResult = await prisma.assessmentResult.findUnique({ where: { studentAssessmentId: attemptId } });
    return { attemptId, resultId: existingResult?.id ?? null, status: attempt.status };
  }

  const now = new Date();
  // Claim the submission atomically: of two concurrent submits (button +
  // timer, two tabs), exactly one proceeds; the other reports "submitted".
  const claim = await prisma.studentAssessment.updateMany({
    where: { id: attemptId, status: "IN_PROGRESS", submittedAt: null },
    data: { submittedAt: now },
  });
  if (claim.count === 0) {
    const existingResult = await prisma.assessmentResult.findUnique({ where: { studentAssessmentId: attemptId } });
    return { attemptId, resultId: existingResult?.id ?? null, status: "SUBMITTED" as const };
  }
  const updates: { id: string; isCorrect: boolean | null; marksObtained: number | null }[] = [];
  const enriched: EnrichedAttempt[] = [];
  let hasPendingSubjective = false;

  for (const qa of attempt.questionAttempts) {
    const shown = effectiveQuestion(qa.question, qa.questionVersion);
    const type = shown.type as QuestionTypeKey;
    const marks = Number(qa.moduleQuestion.marks);
    // G10: per-question negative marks only count when the test turns negative marking on.
    const negativeMarks = effectiveNegativeMarks(Number(qa.moduleQuestion.negativeMarks), attempt.assessment.negativeMarkingEnabled);
    const hasAnswer = Boolean(qa.answer);

    let isCorrect: boolean | null = null;
    let marksObtained: number | null = 0;

    if (isSubjectiveType(type)) {
      hasPendingSubjective = true;
    } else if (hasAnswer) {
      const scored = scoreAnswer(type, shown.content, qa.answer!.response, marks, negativeMarks, shown.markingScheme);
      isCorrect = scored.isCorrect;
      marksObtained = scored.marksObtained;
    }

    updates.push({ id: qa.id, isCorrect, marksObtained });
    enriched.push({
      isCorrect,
      attempted: hasAnswer,
      marksObtained,
      maxMarks: marks,
      timeSpentSeconds: qa.timeSpentSeconds,
      type,
      chapterId: qa.question.chapterId,
      topicId: qa.question.topicId,
      cognitiveLevel: shown.cognitiveLevel as EnrichedAttempt["cognitiveLevel"],
      skills: shown.skills as EnrichedAttempt["skills"],
    });
  }

  await prisma.$transaction([
    ...updates.map((u) => prisma.studentQuestionAttempt.update({ where: { id: u.id }, data: { isCorrect: u.isCorrect, marksObtained: u.marksObtained } })),
    ...attempt.questionAttempts
      .filter((qa) => isSubjectiveType((qa.questionVersion?.type ?? qa.question.type) as QuestionTypeKey))
      .map((qa) =>
        prisma.evaluation.upsert({
          where: { questionAttemptId: qa.id },
          update: {},
          // Phase 5: items whose version has no valid rubric are flagged for the educator up front.
          create: { questionAttemptId: qa.id, status: "PENDING", queueReason: rubricSchema.safeParse(qa.questionVersion?.rubric).success ? "MANUAL" : "NO_RUBRIC" },
        }),
      ),
  ]);

  const totalMaxMarks = enriched.reduce((sum, a) => sum + a.maxMarks, 0);
  const totalMarksObtained = enriched.reduce((sum, a) => sum + (a.marksObtained ?? 0), 0);
  const attemptedCount = enriched.filter((a) => a.attempted).length;
  const correctCount = enriched.filter((a) => a.isCorrect === true).length;
  const accuracyPercent = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;
  const timeSpentSeconds = attempt.startedAt ? Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000) : null;
  const status: "SUBMITTED" | "AUTO_SUBMITTED" = reason === "MANUAL" ? "SUBMITTED" : "AUTO_SUBMITTED";

  await prisma.studentAssessment.update({
    where: { id: attemptId },
    data: {
      status,
      submittedAt: now,
      submissionReason: reason,
      totalMarksObtained,
      totalMaxMarks,
      accuracyPercent,
      timeSpentSeconds,
    },
  });

  const percentage = totalMaxMarks > 0 ? (totalMarksObtained / totalMaxMarks) * 100 : 0;
  const result = await prisma.assessmentResult.create({
    data: {
      studentAssessmentId: attemptId,
      status: hasPendingSubjective ? "EVALUATION_PENDING" : "READY_TO_PUBLISH",
      totalMarksObtained,
      totalMaxMarks,
      percentage,
      accuracyPercent,
    },
  });

  const metrics = computeResultMetrics(enriched);
  await persistResultMetrics(result.id, metrics);
  await recomputeAssessmentMetric(attempt.assessment.id);

  const distinctQuestionIds = [...new Set(attempt.questionAttempts.map((qa) => qa.questionId))];
  for (const questionId of distinctQuestionIds) {
    await recomputeQuestionMetric(questionId).catch(() => undefined);
  }

  await prisma.assessmentEvent.create({
    data: {
      assessmentId: attempt.assessment.id,
      studentAssessmentId: attemptId,
      actorId: attempt.student.userId,
      type: status === "SUBMITTED" ? "TEST_SUBMITTED" : "TEST_AUTO_SUBMITTED",
    },
  });

  await recomputeEvaluationStatus(attempt.assessment.id);

  // A student's own generated test has no teacher to publish it: release the
  // result immediately when everything was auto-scored (self-serve sets are
  // objective-only, so that's always the case). No AI insight per practice
  // set — that's for teacher-published assessments.
  if (attempt.assessment.ownerStudentId && !hasPendingSubjective) {
    await publishResult(result.id, attempt.student.userId, { generateInsight: false });
  }

  return { attemptId, resultId: result.id, status };
}
