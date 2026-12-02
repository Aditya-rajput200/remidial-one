import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { Question, QuestionVersion } from "@/lib/generated/prisma/client";
import { questionContentHash } from "@/lib/questionbank/hash";
import { resolveDifficulty, type LegacyDifficulty } from "@/lib/questionbank/difficulty";
import { QuestionBankValidationError } from "@/lib/questionbank/errors";

/**
 * The only writer of QuestionVersion rows (§B4). Rules:
 * - Question columns are the editable "head"; QuestionVersion is what
 *   scoring, results and (from 3c) the selector read.
 * - A version is *editable in place* only while it is DRAFT or NEEDS_CHANGES
 *   and nothing pins it (no AssessmentModuleQuestion / StudentQuestionAttempt
 *   references it). Otherwise an edit to a versioned field creates version N+1.
 * - Placement (subject/chapter/topic/subtopic), tags, purpose and the
 *   author-readiness `status` are head-only and never fork a version.
 */

type Db = Prisma.TransactionClient | typeof prisma;

/** Fields that live on the version (and are mirrored on the head where a head column exists). */
export type VersionedInput = {
  type: string;
  text: string;
  content: unknown;
  media?: unknown;
  hint?: string | null;
  explanation?: string | null;
  workedSolution?: string | null;
  rubric?: unknown;
  markingScheme?: unknown;
  difficulty?: LegacyDifficulty;
  difficultyLevel?: number;
  cognitiveLevel: string;
  skills: string[];
  estimatedTimeSeconds: number;
  defaultMarks: number;
  defaultNegativeMarks: number;
  isPYQ?: boolean;
  sourceRef?: unknown;
  objectiveIds?: string[];
  passageTitle?: string | null;
  passage?: string | null;
};

export type HeadInput = {
  subjectId?: string | null;
  chapterId?: string | null;
  topicId?: string | null;
  subtopic?: string | null;
  purpose?: string;
  tags?: string[];
  status?: "DRAFT" | "APPROVED" | "ARCHIVED";
};

const json = (value: unknown) => (value === undefined ? undefined : value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue));

/** Objectives must belong to the question's chapter (any topic/subtopic in it) — keeps tagging inside one syllabus. */
async function assertObjectivesFit(db: Db, objectiveIds: string[] | undefined, chapterId: string | null | undefined) {
  if (!objectiveIds?.length) return;
  if (!chapterId) throw new QuestionBankValidationError("Pick a chapter and topic before linking learning objectives.");
  const found = await db.learningObjective.findMany({
    where: { id: { in: objectiveIds }, topic: { chapterId } },
    select: { id: true },
  });
  if (found.length !== new Set(objectiveIds).size) {
    throw new QuestionBankValidationError("Learning objectives must come from this question's chapter.");
  }
}

function versionData(input: VersionedInput) {
  const { difficulty, difficultyLevel } = resolveDifficulty({ difficultyLevel: input.difficultyLevel, difficulty: input.difficulty });
  return {
    type: input.type as Question["type"],
    text: input.text,
    content: input.content as Prisma.InputJsonValue,
    media: json(input.media),
    hint: input.hint ?? null,
    explanation: input.explanation ?? null,
    workedSolution: input.workedSolution ?? null,
    rubric: json(input.rubric ?? null),
    markingScheme: json(input.markingScheme ?? null),
    difficulty,
    difficultyLevel,
    cognitiveLevel: input.cognitiveLevel as Question["cognitiveLevel"],
    skills: input.skills as Question["skills"],
    estimatedTimeSeconds: input.estimatedTimeSeconds,
    defaultMarks: input.defaultMarks,
    defaultNegativeMarks: input.defaultNegativeMarks,
    isPYQ: input.isPYQ ?? false,
    sourceRef: json(input.sourceRef ?? null),
    passageTitle: input.passageTitle?.trim() || null,
    passage: input.passage?.trim() || null,
    contentHash: questionContentHash({ type: input.type, text: `${input.passage ?? ""}\n${input.text}`, content: input.content }),
  };
}

/** Head columns mirrored from a version (the head has no rubric/markingScheme/workedSolution/sourceRef columns). */
function headMirror(v: ReturnType<typeof versionData>) {
  return {
    type: v.type,
    text: v.text,
    content: v.content,
    media: v.media,
    hint: v.hint,
    explanation: v.explanation,
    difficulty: v.difficulty,
    difficultyLevel: v.difficultyLevel,
    cognitiveLevel: v.cognitiveLevel,
    skills: v.skills,
    estimatedTimeSeconds: v.estimatedTimeSeconds,
    defaultMarks: v.defaultMarks,
    defaultNegativeMarks: v.defaultNegativeMarks,
  };
}

export async function isVersionPinned(db: Db, versionId: string): Promise<boolean> {
  const [modules, attempts] = await Promise.all([
    db.assessmentModuleQuestion.count({ where: { questionVersionId: versionId } }),
    db.studentQuestionAttempt.count({ where: { questionVersionId: versionId } }),
  ]);
  return modules + attempts > 0;
}

export function isVersionEditableStatus(status: QuestionVersion["reviewStatus"]): boolean {
  return status === "DRAFT" || status === "NEEDS_CHANGES";
}

export async function createQuestionWithVersion(
  input: VersionedInput & HeadInput & { source?: "MANUAL" | "AI_GENERATED" | "IMPORTED"; aiMeta?: unknown },
  actor: { id: string },
) {
  await assertObjectivesFit(prisma, input.objectiveIds, input.chapterId);
  const v = versionData(input);
  const source = input.source ?? "MANUAL";

  return prisma.$transaction(async (tx) => {
    const question = await tx.question.create({
      data: {
        createdById: actor.id,
        subjectId: input.subjectId ?? null,
        chapterId: input.chapterId ?? null,
        topicId: input.topicId ?? null,
        subtopic: input.subtopic ?? null,
        purpose: (input.purpose ?? "ASSESSMENT") as Question["purpose"],
        tags: input.tags ?? [],
        // Author readiness: a mentor's own question is usable in their own
        // tests straight away (pre-3b behaviour); independent review is the
        // separate gate for generated tests.
        status: input.status ?? "APPROVED",
        source,
        aiMeta: json(input.aiMeta),
        ...headMirror(v),
      },
    });
    const version = await tx.questionVersion.create({
      data: {
        ...v,
        questionId: question.id,
        versionNo: 1,
        source,
        createdById: actor.id,
        objectives: input.objectiveIds?.length ? { create: input.objectiveIds.map((objectiveId) => ({ objectiveId })) } : undefined,
      },
    });
    return tx.question.update({ where: { id: question.id }, data: { currentVersionId: version.id } });
  });
}

const VERSIONED_KEYS = [
  "type",
  "text",
  "content",
  "media",
  "hint",
  "explanation",
  "workedSolution",
  "rubric",
  "markingScheme",
  "difficulty",
  "difficultyLevel",
  "cognitiveLevel",
  "skills",
  "estimatedTimeSeconds",
  "defaultMarks",
  "defaultNegativeMarks",
  "isPYQ",
  "sourceRef",
  "objectiveIds",
  "passageTitle",
  "passage",
] as const;

export function touchesVersionedFields(patch: Record<string, unknown>): boolean {
  return VERSIONED_KEYS.some((key) => patch[key] !== undefined);
}

/**
 * Applies an edit. Returns the updated head plus whether a new version was
 * forked (so the UI can say "your edit is v3, awaiting review; tests keep v2").
 */
export async function updateQuestion(
  questionId: string,
  patch: Partial<VersionedInput> & HeadInput,
  actor: { id: string },
) {
  return prisma.$transaction(async (tx) => {
    const question = await tx.question.findUniqueOrThrow({
      where: { id: questionId },
      include: { currentVersion: { include: { objectives: { select: { objectiveId: true } } } } },
    });

    const head: Prisma.QuestionUncheckedUpdateInput = {
      ...(patch.subjectId !== undefined ? { subjectId: patch.subjectId } : {}),
      ...(patch.chapterId !== undefined ? { chapterId: patch.chapterId } : {}),
      ...(patch.topicId !== undefined ? { topicId: patch.topicId } : {}),
      ...(patch.subtopic !== undefined ? { subtopic: patch.subtopic } : {}),
      ...(patch.purpose !== undefined ? { purpose: patch.purpose as Question["purpose"] } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
      ...(patch.status !== undefined ? { status: patch.status, isArchived: patch.status === "ARCHIVED" } : {}),
    };

    if (!touchesVersionedFields(patch as Record<string, unknown>)) {
      const updated = await tx.question.update({ where: { id: questionId }, data: head });
      return { question: updated, forkedVersion: false };
    }

    const current = question.currentVersion;
    const chapterId = patch.chapterId !== undefined ? patch.chapterId : question.chapterId;
    // A placement change can invalidate existing objective links; re-check whatever set will be stored.
    const objectiveIds = patch.objectiveIds ?? current?.objectives.map((o) => o.objectiveId) ?? [];
    await assertObjectivesFit(tx, objectiveIds, chapterId);

    const merged: VersionedInput = {
      type: patch.type ?? current?.type ?? question.type,
      text: patch.text ?? current?.text ?? question.text,
      content: patch.content ?? current?.content ?? question.content,
      media: patch.media !== undefined ? patch.media : (current?.media ?? question.media),
      hint: patch.hint !== undefined ? patch.hint : (current?.hint ?? question.hint),
      explanation: patch.explanation !== undefined ? patch.explanation : (current?.explanation ?? question.explanation),
      workedSolution: patch.workedSolution !== undefined ? patch.workedSolution : (current?.workedSolution ?? null),
      rubric: patch.rubric !== undefined ? patch.rubric : (current?.rubric ?? null),
      markingScheme: patch.markingScheme !== undefined ? patch.markingScheme : (current?.markingScheme ?? null),
      // An explicit level wins; else a changed legacy enum; else keep the current level.
      difficultyLevel:
        patch.difficultyLevel ?? (patch.difficulty ? resolveDifficulty({ difficulty: patch.difficulty }).difficultyLevel : (current?.difficultyLevel ?? question.difficultyLevel)),
      cognitiveLevel: patch.cognitiveLevel ?? current?.cognitiveLevel ?? question.cognitiveLevel,
      skills: patch.skills ?? current?.skills ?? question.skills,
      estimatedTimeSeconds: patch.estimatedTimeSeconds ?? current?.estimatedTimeSeconds ?? question.estimatedTimeSeconds,
      defaultMarks: patch.defaultMarks ?? Number(current?.defaultMarks ?? question.defaultMarks),
      defaultNegativeMarks: patch.defaultNegativeMarks ?? Number(current?.defaultNegativeMarks ?? question.defaultNegativeMarks),
      isPYQ: patch.isPYQ ?? current?.isPYQ ?? false,
      sourceRef: patch.sourceRef !== undefined ? patch.sourceRef : (current?.sourceRef ?? null),
      objectiveIds,
      passageTitle: patch.passageTitle !== undefined ? patch.passageTitle : (current?.passageTitle ?? null),
      passage: patch.passage !== undefined ? patch.passage : (current?.passage ?? null),
    };
    const v = versionData(merged);

    const editableInPlace = current && isVersionEditableStatus(current.reviewStatus) && !(await isVersionPinned(tx, current.id));

    let versionId: string;
    if (editableInPlace) {
      await tx.questionVersion.update({ where: { id: current.id }, data: v });
      await tx.questionVersionObjective.deleteMany({ where: { questionVersionId: current.id } });
      if (objectiveIds.length) {
        await tx.questionVersionObjective.createMany({ data: objectiveIds.map((objectiveId) => ({ questionVersionId: current.id, objectiveId })) });
      }
      versionId = current.id;
    } else {
      const latest = await tx.questionVersion.aggregate({ where: { questionId }, _max: { versionNo: true } });
      const created = await tx.questionVersion.create({
        data: {
          ...v,
          questionId,
          versionNo: (latest._max.versionNo ?? 0) + 1,
          source: question.source,
          createdById: actor.id,
          objectives: objectiveIds.length ? { create: objectiveIds.map((objectiveId) => ({ objectiveId })) } : undefined,
        },
      });
      versionId = created.id;
    }

    const updated = await tx.question.update({
      where: { id: questionId },
      data: { ...head, ...headMirror(v), currentVersionId: versionId },
    });
    return { question: updated, forkedVersion: !editableInPlace };
  });
}

/**
 * Freezes every module question of an assessment to its question's current
 * version (called on the DRAFT/REVIEW/SCHEDULED → LIVE transition). Already
 * pinned rows are left alone. One statement, so it's atomic with respect to
 * concurrent question edits that would fork a new current version.
 */
export async function pinAssessmentVersions(db: Db, assessmentId: string): Promise<number> {
  return db.$executeRaw`
    UPDATE "AssessmentModuleQuestion" amq
    SET "questionVersionId" = q."currentVersionId"
    FROM "AssessmentModule" m, "Question" q
    WHERE m."id" = amq."moduleId"
      AND m."assessmentId" = ${assessmentId}
      AND q."id" = amq."questionId"
      AND amq."questionVersionId" IS NULL
      AND q."currentVersionId" IS NOT NULL`;
}

/**
 * Safety net for questions created by a path that didn't write a version
 * (e.g. a bulk `createMany`): snapshot the head as the next version and make
 * it current. Idempotent — a question that already has one is left alone.
 */
export async function ensureCurrentVersion(questionId: string): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const q = await tx.question.findUniqueOrThrow({ where: { id: questionId } });
    if (q.currentVersionId) return q.currentVersionId;
    const latest = await tx.questionVersion.aggregate({ where: { questionId }, _max: { versionNo: true } });
    const v = versionData({
      type: q.type,
      text: q.text,
      content: q.content,
      media: q.media,
      hint: q.hint,
      explanation: q.explanation,
      difficultyLevel: q.difficultyLevel,
      cognitiveLevel: q.cognitiveLevel,
      skills: q.skills,
      estimatedTimeSeconds: q.estimatedTimeSeconds,
      defaultMarks: Number(q.defaultMarks),
      defaultNegativeMarks: Number(q.defaultNegativeMarks),
    });
    const version = await tx.questionVersion.create({
      data: { ...v, questionId, versionNo: (latest._max.versionNo ?? 0) + 1, source: q.source, createdById: q.createdById },
    });
    await tx.question.update({ where: { id: questionId }, data: { currentVersionId: version.id, difficultyLevel: v.difficultyLevel } });
    return version.id;
  });
}

/** Ensures every question in the assessment has a current version, then pins them all. */
export async function freezeAssessmentQuestions(assessmentId: string): Promise<number> {
  const unversioned = await prisma.assessmentModuleQuestion.findMany({
    where: { module: { assessmentId }, questionVersionId: null, question: { currentVersionId: null } },
    select: { questionId: true },
  });
  for (const { questionId } of unversioned) await ensureCurrentVersion(questionId);
  return pinAssessmentVersions(prisma, assessmentId);
}
