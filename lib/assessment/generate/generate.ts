import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { AttemptStateError } from "@/lib/assessment/errors";
import { buildPublishedSnapshot } from "@/lib/assessment/lifecycle";
import { startOrResumeAttempt } from "@/lib/assessment/attempt";
import { resolveStudentScope } from "@/lib/curriculum/scope";
import { classLabel } from "@/lib/curriculum/stage";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import {
  KIND_LABEL,
  SELF_SERVE_TYPES,
  durationMinutesFor,
  resolveBlueprint,
  type GenerateRequest,
  type ResolvedBlueprint,
} from "@/lib/assessment/generate/blueprint";
import { orderForPresentation, selectQuestions, type Candidate, type Pick, type TopicTarget } from "@/lib/assessment/generate/selector";
import { targetDifficultyForMastery } from "@/lib/mastery/compute";

/**
 * Builds a test from a blueprint (§B6/B7). Two entry points:
 * - generateForStudent: self-serve practice/chapter/full/custom. Scope comes
 *   from the student's academic profile (resolveStudentScope — never from the
 *   request), only reviewer-approved versions of objective types are used,
 *   and the result is a LIVE, single-attempt test owned by the student.
 * - generateDraftForMentor: same selector over a syllabus the mentor picks;
 *   creates a DRAFT the mentor finishes in the normal builder.
 * Every module question is pinned to the reviewed version it was chosen as
 * and carries its reason code.
 */

const RECENT_DAYS = 30;

type ScopeTopics = { syllabusId: string; subjectId: string; topicIds: string[]; topicNames: Record<string, string> };

/** Topics in one syllabus, optionally narrowed to chapters/topics — rejecting ids from anywhere else. */
async function resolveTopics(syllabusId: string, chapterIds: string[], topicIds: string[]): Promise<ScopeTopics> {
  const syllabus = await prisma.syllabus.findUnique({
    where: { id: syllabusId },
    select: {
      id: true,
      subjectId: true,
      chapters: {
        orderBy: [{ order: "asc" }, { name: "asc" }],
        select: { id: true, topics: { orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true, parentTopicId: true } } },
      },
    },
  });
  if (!syllabus) throw new AttemptStateError("That syllabus isn't available.");

  const allTopics = syllabus.chapters.flatMap((c) => c.topics.map((t) => ({ ...t, chapterId: c.id })));
  const knownChapters = new Set(syllabus.chapters.map((c) => c.id));
  const knownTopics = new Map(allTopics.map((t) => [t.id, t]));
  if (chapterIds.some((id) => !knownChapters.has(id)) || topicIds.some((id) => !knownTopics.has(id))) {
    // Product rule 1: never outside the selected syllabus.
    throw new AttemptStateError("Some of the chosen chapters or topics aren't in your syllabus.");
  }

  let chosen = allTopics;
  if (chapterIds.length || topicIds.length) {
    const wantedTopics = new Set(topicIds);
    // A chosen topic brings its subtopics along.
    for (const t of allTopics) if (t.parentTopicId && wantedTopics.has(t.parentTopicId)) wantedTopics.add(t.id);
    const wantedChapters = new Set(chapterIds);
    chosen = allTopics.filter((t) => wantedChapters.has(t.chapterId) || wantedTopics.has(t.id));
  }
  return {
    syllabusId: syllabus.id,
    subjectId: syllabus.subjectId,
    topicIds: chosen.map((t) => t.id),
    topicNames: Object.fromEntries(chosen.map((t) => [t.id, t.name])),
  };
}

/** Reviewer-approved, non-retired questions in these topics, as selector candidates. */
async function loadCandidates(topicIds: string[], allowedTypes: readonly string[] | null, studentId: string | null): Promise<Candidate[]> {
  if (!topicIds.length) return [];
  const questions = await prisma.question.findMany({
    where: {
      topicId: { in: topicIds },
      isArchived: false,
      status: { not: "ARCHIVED" },
      reviewedVersionId: { not: null },
      ...(allowedTypes ? { reviewedVersion: { type: { in: allowedTypes as never[] } } } : {}),
    },
    select: {
      id: true,
      topicId: true,
      variantGroupId: true,
      usageCount: true,
      reviewedVersion: {
        select: {
          id: true,
          type: true,
          difficultyLevel: true,
          estimatedTimeSeconds: true,
          defaultMarks: true,
          isPYQ: true,
          objectives: { select: { objectiveId: true } },
        },
      },
    },
    take: 2000,
  });

  const lastSeen = new Map<string, number>();
  if (studentId && questions.length) {
    const since = new Date(Date.now() - RECENT_DAYS * 86_400_000);
    const seen = await prisma.studentQuestionAttempt.findMany({
      where: { studentAssessment: { studentId, createdAt: { gte: since } }, questionId: { in: questions.map((q) => q.id) } },
      select: { questionId: true, studentAssessment: { select: { createdAt: true } } },
    });
    for (const s of seen) {
      const t = s.studentAssessment.createdAt.getTime();
      if ((lastSeen.get(s.questionId) ?? 0) < t) lastSeen.set(s.questionId, t);
    }
  }

  return questions.flatMap((q) => {
    const v = q.reviewedVersion;
    if (!v || !q.topicId) return [];
    return [
      {
        questionId: q.id,
        versionId: v.id,
        topicId: q.topicId,
        objectiveIds: v.objectives.map((o) => o.objectiveId),
        difficultyLevel: v.difficultyLevel,
        type: v.type,
        variantGroupId: q.variantGroupId,
        estimatedTimeSeconds: v.estimatedTimeSeconds,
        defaultMarks: Number(v.defaultMarks),
        exposure: q.usageCount,
        lastSeenAt: lastSeen.get(q.id) ?? null,
        isPYQ: v.isPYQ,
      },
    ];
  });
}

/**
 * Phase 4: which topics a mastery-driven set covers and at what level.
 * - REMEDIAL: weak topics (evidence-based) + their in-syllabus prerequisites
 *   that aren't solid yet; start one level below mastery.
 * - REVISION: topics whose spaced-revision date has come; at mastery level.
 * - PRACTICE with automatic difficulty: each assessed topic at its own level.
 * - DIAGNOSTIC: every topic, stage starting level (no evidence assumed).
 * All of it stays inside the student's syllabus topics (product rule 1).
 */
async function masteryPlan(
  studentId: string,
  request: GenerateRequest,
  scope: ScopeTopics,
  explicitLevel: number | null,
): Promise<{ topics: ScopeTopics; topicTargets: Record<string, TopicTarget> | undefined }> {
  const mastery = await prisma.topicMastery.findMany({
    where: { studentId, topicId: { in: scope.topicIds } },
    select: { topicId: true, level: true, score: true, evidenceCount: true, nextReviewAt: true, lastEvidenceAt: true },
  });
  const byTopic = new Map(mastery.map((m) => [m.topicId, m]));
  const name = (id: string) => scope.topicNames[id] ?? "this topic";
  const narrow = (ids: string[]): ScopeTopics => ({ ...scope, topicIds: scope.topicIds.filter((t) => ids.includes(t)) });
  const now = Date.now();

  if (request.kind === "REMEDIAL") {
    const weak = mastery
      .filter((m) => m.evidenceCount >= 3 && (m.level <= 2 || Number(m.score) < 0.5))
      .filter((m) => !request.topicIds.length || request.topicIds.includes(m.topicId))
      .sort((a, b) => Number(a.score) - Number(b.score))
      .slice(0, 4);
    if (!weak.length) throw new AttemptStateError("Nothing needs strengthening right now — great work! Try regular practice instead.");
    const prereqs = await prisma.topicPrerequisite.findMany({
      where: { topicId: { in: weak.map((w) => w.topicId) }, prerequisiteTopicId: { in: scope.topicIds } },
      select: { topicId: true, prerequisiteTopicId: true },
    });
    const targets: Record<string, TopicTarget> = {};
    for (const p of prereqs) {
      const level = byTopic.get(p.prerequisiteTopicId)?.level ?? 1;
      if (level >= 3) continue;
      targets[p.prerequisiteTopicId] = {
        level: targetDifficultyForMastery(level, "remedial"),
        reasonCode: "PREREQUISITE",
        reasonDetail: `${name(p.prerequisiteTopicId)} is a building block for ${name(p.topicId)}.`,
      };
    }
    for (const w of weak) {
      targets[w.topicId] = {
        level: targetDifficultyForMastery(w.level, "remedial"),
        reasonCode: "WEAK_TOPIC",
        reasonDetail: `Building up ${name(w.topicId)} step by step (your recent score here was ${Math.round(Number(w.score) * 100)}%).`,
      };
    }
    return { topics: narrow(Object.keys(targets)), topicTargets: targets };
  }

  if (request.kind === "REVISION") {
    const due = mastery
      .filter((m) => m.nextReviewAt && m.nextReviewAt.getTime() <= now)
      .filter((m) => !request.topicIds.length || request.topicIds.includes(m.topicId));
    if (!due.length) throw new AttemptStateError("No revision is due yet — your topics are all fresh.");
    const targets: Record<string, TopicTarget> = {};
    for (const m of due) {
      const days = m.lastEvidenceAt ? Math.max(1, Math.round((now - m.lastEvidenceAt.getTime()) / 86_400_000)) : null;
      targets[m.topicId] = {
        level: targetDifficultyForMastery(m.level, "revision"),
        reasonCode: "RETENTION_CHECK",
        reasonDetail: `Checking you still remember ${name(m.topicId)}${days ? ` (last practised ${days} day${days === 1 ? "" : "s"} ago)` : ""}.`,
      };
    }
    return { topics: narrow(Object.keys(targets)), topicTargets: targets };
  }

  if (request.kind === "DIAGNOSTIC") {
    const targets: Record<string, TopicTarget> = {};
    for (const t of scope.topicIds) {
      // No level: difficulty comes from the stage mix; only the reason is set.
      targets[t] = { reasonCode: "COVERAGE", reasonDetail: `Finding your starting point in ${name(t)}.` };
    }
    return { topics: scope, topicTargets: targets };
  }

  if (request.kind === "PRACTICE" && explicitLevel === null && mastery.length) {
    const targets: Record<string, TopicTarget> = {};
    for (const m of mastery) {
      const level = targetDifficultyForMastery(m.level, "practice");
      targets[m.topicId] = { level, reasonCode: "COVERAGE", reasonDetail: `${name(m.topicId)} at your current level (${level}).` };
    }
    return { topics: scope, topicTargets: targets };
  }
  return { topics: scope, topicTargets: undefined };
}

function minimumUseful(count: number) {
  return Math.min(3, count);
}

type CreateInput = {
  title: string;
  description: string;
  blueprint: ResolvedBlueprint;
  request: GenerateRequest;
  scope: ScopeTopics;
  picks: Pick[];
  shortfall: number;
  seed: string;
  createdById: string;
  ownerStudentId: string | null;
  status: "LIVE" | "DRAFT";
};

async function createGeneratedAssessment(input: CreateInput) {
  const ordered = orderForPresentation(input.picks, input.scope.topicIds);
  const totalMarks = ordered.reduce((sum, p) => sum + p.candidate.defaultMarks, 0);
  const durationMinutes = durationMinutesFor(
    ordered.map((p) => p.candidate.estimatedTimeSeconds),
    input.blueprint.timeFactor,
  );
  const isPractice = input.blueprint.mode === "PRACTICE";

  const assessment = await prisma.$transaction(async (tx) => {
    const created = await tx.assessment.create({
      data: {
        createdById: input.createdById,
        ownerStudentId: input.ownerStudentId,
        title: input.title,
        description: input.description,
        subjectId: input.scope.subjectId,
        syllabusId: input.scope.syllabusId,
        kind: input.blueprint.kind,
        mode: input.blueprint.mode,
        blueprint: {
          request: input.request,
          resolved: input.blueprint,
          seed: input.seed,
          shortfall: input.shortfall,
          generatedAt: new Date().toISOString(),
        } as unknown as Prisma.InputJsonValue,
        durationMinutes,
        totalMarks,
        attemptLimit: 1,
        status: input.status,
        // Self-generated work is the student's own: full feedback, no negatives.
        negativeMarkingEnabled: false,
        randomizeOptions: true,
        freeNavigation: true,
        autoSubmitOnExpiry: true,
        resultVisibility: input.ownerStudentId ? "FULL_DETAIL" : "SCORE_ONLY",
        showCorrectAnswers: Boolean(input.ownerStudentId),
        showSolutions: Boolean(input.ownerStudentId),
        instructions: isPractice
          ? "Practice mode: answer a question, then tap “Check answer” to see if you're right and why. Take your time."
          : "Answer every question, then submit. Your result and explanations appear after you submit.",
        modules: {
          create: {
            name: "Questions",
            order: 0,
            questions: {
              create: ordered.map((p, i) => ({
                questionId: p.candidate.questionId,
                questionVersionId: p.candidate.versionId,
                order: i,
                marks: p.candidate.defaultMarks,
                negativeMarks: 0,
                reasonCode: p.reasonCode,
                reasonDetail: p.reasonDetail,
              })),
            },
          },
        },
        ...(input.ownerStudentId ? { assignments: { create: { studentId: input.ownerStudentId } } } : {}),
      },
    });
    await tx.question.updateMany({ where: { id: { in: ordered.map((p) => p.candidate.questionId) } }, data: { usageCount: { increment: 1 } } });
    return created;
  });

  if (input.status === "LIVE") {
    await prisma.assessment.update({
      where: { id: assessment.id },
      data: { publishedSnapshot: (await buildPublishedSnapshot(assessment.id)) as Prisma.InputJsonValue },
    });
  }
  return assessment;
}

export async function generateForStudent(userId: string, request: GenerateRequest) {
  if (!checkRateLimit(`generate:${userId}`, 30, 60 * 60 * 1000)) throw new RateLimitedError("You've started a lot of sets this hour — try again a little later.");

  const student = await prisma.studentProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!student) throw new AttemptStateError("Student profile not found.");
  const scope = await resolveStudentScope(student.id);
  if (!scope.hasProfile || !scope.stage || !scope.classLevel) {
    throw new AttemptStateError("Set up your class and board first (Dashboard → Set up my learning).");
  }
  const subject = scope.subjects.find((s) => s.subjectId === request.subjectId);
  if (!subject) throw new AttemptStateError("That subject isn't in your learning profile.");
  if (!subject.syllabusId) throw new AttemptStateError(`The ${subject.subjectName} syllabus for your class isn't published yet.`);

  const allTopics = await resolveTopics(subject.syllabusId, request.chapterIds, request.topicIds);
  const blueprint = resolveBlueprint(request, scope.stage);
  const { topics, topicTargets } = await masteryPlan(student.id, request, allTopics, blueprint.difficultyLevel);
  const candidates = await loadCandidates(topics.topicIds, SELF_SERVE_TYPES, student.id);
  const seed = randomUUID();
  const { picks, shortfall } = selectQuestions(candidates, {
    count: blueprint.count,
    topicIds: topics.topicIds,
    topicNames: topics.topicNames,
    difficultyMix: blueprint.difficultyMix,
    seed,
    nowMs: Date.now(),
    recentDays: RECENT_DAYS,
    topicTargets,
    preferPYQ: blueprint.kind === "EXAM_READINESS",
  });
  if (picks.length < minimumUseful(blueprint.count)) {
    throw new AttemptStateError(
      picks.length === 0
        ? "There aren't any reviewed questions for this selection yet. Try a different chapter, or check back soon."
        : `Only ${picks.length} reviewed question${picks.length === 1 ? "" : "s"} available here so far — pick a wider selection.`,
    );
  }

  const assessment = await createGeneratedAssessment({
    title: `${KIND_LABEL[blueprint.kind]} · ${subject.subjectName}`,
    description: `${classLabel(scope.classLevel)} · ${picks.length} questions${shortfall ? ` (fewer than the ${blueprint.count} asked for — the bank is still growing)` : ""}`,
    blueprint,
    request,
    scope: topics,
    picks,
    shortfall,
    seed,
    createdById: userId,
    ownerStudentId: student.id,
    status: "LIVE",
  });
  const attempt = await startOrResumeAttempt(assessment.id, userId);
  await recordAuditLog({
    actorId: userId,
    action: "ASSESSMENT_GENERATED",
    resourceType: "Assessment",
    resourceId: assessment.id,
    metadata: { kind: blueprint.kind, picks: picks.length, shortfall },
  });
  return { assessmentId: assessment.id, attemptId: attempt.id, questionCount: picks.length, shortfall };
}

export async function generateDraftForMentor(
  user: { id: string },
  request: GenerateRequest & { syllabusId: string; title?: string },
) {
  if (!checkRateLimit(`generate:${user.id}`, 60, 60 * 60 * 1000)) throw new RateLimitedError();
  const syllabus = await prisma.syllabus.findUnique({
    where: { id: request.syllabusId },
    select: { id: true, status: true, classLevel: true, subjectId: true, subject: { select: { name: true } }, board: { select: { code: true } } },
  });
  if (!syllabus || syllabus.status !== "ACTIVE") throw new AttemptStateError("Choose a published syllabus.");
  if (syllabus.subjectId !== request.subjectId) throw new AttemptStateError("The subject doesn't match the syllabus.");

  const { stageForClass } = await import("@/lib/curriculum/stage");
  const stage = stageForClass(syllabus.classLevel);
  const topics = await resolveTopics(syllabus.id, request.chapterIds, request.topicIds);
  const blueprint = resolveBlueprint(request, stage);
  // Mentors may include written-answer questions — they mark them.
  const candidates = await loadCandidates(topics.topicIds, null, null);
  const seed = randomUUID();
  const { picks, shortfall } = selectQuestions(candidates, {
    count: blueprint.count,
    topicIds: topics.topicIds,
    topicNames: topics.topicNames,
    difficultyMix: blueprint.difficultyMix,
    seed,
    nowMs: Date.now(),
  });
  if (picks.length === 0) throw new AttemptStateError("No reviewed questions match this selection yet.");

  const assessment = await createGeneratedAssessment({
    title: request.title?.trim() || `${KIND_LABEL[blueprint.kind]} · ${syllabus.subject.name} · ${classLabel(syllabus.classLevel)} (${syllabus.board.code})`,
    description: `Generated from the syllabus: ${picks.length} reviewed questions${shortfall ? `, ${shortfall} short of the ${blueprint.count} requested` : ""}. Review, adjust and assign before publishing.`,
    blueprint,
    request,
    scope: topics,
    picks,
    shortfall,
    seed,
    createdById: user.id,
    ownerStudentId: null,
    status: "DRAFT",
  });
  await recordAuditLog({
    actorId: user.id,
    action: "ASSESSMENT_GENERATED",
    resourceType: "Assessment",
    resourceId: assessment.id,
    metadata: { kind: blueprint.kind, picks: picks.length, shortfall, draft: true },
  });
  return { assessmentId: assessment.id, questionCount: picks.length, shortfall };
}
