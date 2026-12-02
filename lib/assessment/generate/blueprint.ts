import { z } from "zod";
import type { LearningStage } from "@/lib/curriculum/stage";
import { STAGE_PRESETS } from "@/lib/curriculum/stage";

/**
 * What a student (or mentor) asks for, and the fully-resolved recipe the
 * generator runs (§B6). Pure and client-safe so the practice centre can show
 * the same defaults it will get.
 */

export const GENERATABLE_KINDS = ["PRACTICE", "CHAPTER", "FULL_SYLLABUS", "CUSTOM", "DIAGNOSTIC", "REMEDIAL", "REVISION", "EXAM_READINESS"] as const;
export type GeneratableKind = (typeof GENERATABLE_KINDS)[number];

/** Self-serve sets are objective-only: nobody is assigned to mark a student's own practice, and we never invent a score. */
export const SELF_SERVE_TYPES = ["MCQ", "MULTIPLE_CORRECT", "TRUE_FALSE", "FILL_BLANK", "MATCH_FOLLOWING", "NUMERICAL", "EQUATION", "SEQUENCE"] as const;

export const MAX_GENERATED_COUNT = 50;

export const generateRequestSchema = z
  .object({
    kind: z.enum(GENERATABLE_KINDS),
    subjectId: z.string().min(1),
    chapterIds: z.array(z.string().min(1)).max(50).default([]),
    topicIds: z.array(z.string().min(1)).max(200).default([]),
    /** null/omitted = automatic (stage default; mastery-driven from Phase 4). */
    difficultyLevel: z.number().int().min(1).max(5).nullable().optional(),
    count: z.number().int().min(3).max(MAX_GENERATED_COUNT).optional(),
    mode: z.enum(["PRACTICE", "FORMAL"]).optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.kind === "PRACTICE" || v.kind === "CUSTOM") && !v.chapterIds.length && !v.topicIds.length) {
      ctx.addIssue({ code: "custom", message: "Pick at least one chapter or topic", path: ["chapterIds"] });
    }
    if (v.kind === "CHAPTER" && v.chapterIds.length !== 1) {
      ctx.addIssue({ code: "custom", message: "A chapter test covers exactly one chapter", path: ["chapterIds"] });
    }
  });
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

export type DifficultyMix = Partial<Record<1 | 2 | 3 | 4 | 5, number>>;

/** Balanced test mixes per stage — younger children see fewer hard items. */
export const STAGE_TEST_MIX: Record<LearningStage, DifficultyMix> = {
  FOUNDATION: { 1: 0.3, 2: 0.4, 3: 0.25, 4: 0.05 },
  CONCEPTUAL: { 1: 0.1, 2: 0.3, 3: 0.35, 4: 0.2, 5: 0.05 },
  EXCELLENCE: { 1: 0.05, 2: 0.2, 3: 0.35, 4: 0.25, 5: 0.15 },
};

/** A mix centred on one level (±1 for variety), clipped to the stage's range. */
export function centredMix(level: number, stage: LearningStage): DifficultyMix {
  const { min, max } = STAGE_PRESETS[stage].difficultyRange;
  const mix: DifficultyMix = {};
  const add = (l: number, w: number) => {
    const clamped = Math.min(max, Math.max(min, l)) as 1 | 2 | 3 | 4 | 5;
    mix[clamped] = (mix[clamped] ?? 0) + w;
  };
  add(level, 0.6);
  add(level - 1, 0.2);
  add(level + 1, 0.2);
  return mix;
}

export type ResolvedBlueprint = {
  kind: GeneratableKind;
  mode: "PRACTICE" | "FORMAL";
  count: number;
  difficultyMix: DifficultyMix;
  difficultyLevel: number | null;
  /** Seconds of allowance per estimated second of work. */
  timeFactor: number;
};

export function resolveBlueprint(req: GenerateRequest, stage: LearningStage): ResolvedBlueprint {
  const preset = STAGE_PRESETS[stage];
  const practiceLike = req.kind === "PRACTICE" || req.kind === "REMEDIAL" || req.kind === "REVISION";
  const practiceSize = Math.round((preset.practiceSetSize.min + preset.practiceSetSize.max) / 2);
  const defaultCount: Record<GeneratableKind, number> = {
    PRACTICE: practiceSize,
    REMEDIAL: practiceSize,
    REVISION: Math.min(10, preset.practiceSetSize.max),
    CHAPTER: stage === "FOUNDATION" ? 10 : 15,
    FULL_SYLLABUS: stage === "FOUNDATION" ? 15 : 25,
    CUSTOM: 10,
    DIAGNOSTIC: preset.diagnostic.maxQuestions,
    EXAM_READINESS: stage === "EXCELLENCE" ? 30 : 20,
  };
  const level = req.difficultyLevel ?? null;
  const difficultyMix =
    level !== null ? centredMix(level, stage) : practiceLike ? centredMix(preset.startingDifficulty, stage) : STAGE_TEST_MIX[stage];
  return {
    kind: req.kind,
    mode: req.mode ?? (practiceLike ? "PRACTICE" : "FORMAL"),
    count: Math.min(req.count ?? defaultCount[req.kind], MAX_GENERATED_COUNT),
    difficultyMix,
    difficultyLevel: level,
    timeFactor: practiceLike ? 3 : req.kind === "DIAGNOSTIC" ? 2 : req.kind === "EXAM_READINESS" ? 1.25 : 1.5,
  };
}

export const KIND_LABEL: Record<GeneratableKind, string> = {
  PRACTICE: "Practice",
  CHAPTER: "Chapter test",
  FULL_SYLLABUS: "Full syllabus test",
  CUSTOM: "Custom test",
  DIAGNOSTIC: "Starting-point check",
  REMEDIAL: "Strengthen weak topics",
  REVISION: "Revision",
  EXAM_READINESS: "Exam readiness test",
};

/** Minutes for a generated test: estimated work × factor, rounded up to 5, at least 10. */
export function durationMinutesFor(estimatedSeconds: number[], timeFactor: number): number {
  const total = estimatedSeconds.reduce((a, b) => a + b, 0) * timeFactor;
  return Math.max(10, Math.ceil(total / 60 / 5) * 5);
}
