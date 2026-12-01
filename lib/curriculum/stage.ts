/**
 * Learning stages for Classes 3–12 (docs/class-3-12-assessment-ecosystem.md
 * §B2). The stage is always *derived* from the class level, never stored, so
 * a student moving from Class 5 to 6 changes stage with no data migration.
 *
 * Pure and client-safe: the onboarding wizard and (later) the test player and
 * generator all read the same preset table.
 */

export const MIN_CLASS_LEVEL = 3;
export const MAX_CLASS_LEVEL = 12;
export const CLASS_LEVELS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type ClassLevel = (typeof CLASS_LEVELS)[number];

export type LearningStage = "FOUNDATION" | "CONCEPTUAL" | "EXCELLENCE";

export function isClassLevel(value: unknown): value is ClassLevel {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_CLASS_LEVEL && value <= MAX_CLASS_LEVEL;
}

export function stageForClass(classLevel: number): LearningStage {
  if (!isClassLevel(classLevel)) throw new RangeError(`Class level must be ${MIN_CLASS_LEVEL}–${MAX_CLASS_LEVEL}, got ${classLevel}`);
  if (classLevel <= 5) return "FOUNDATION";
  if (classLevel <= 8) return "CONCEPTUAL";
  return "EXCELLENCE";
}

export type StagePreset = {
  stage: LearningStage;
  label: string;
  classRange: string;
  diagnostic: { minQuestions: number; maxQuestions: number; maxMinutes: number };
  practiceSetSize: { min: number; max: number };
  difficultyRange: { min: 1 | 2 | 3 | 4 | 5; max: 1 | 2 | 3 | 4 | 5 };
  startingDifficulty: 1 | 2 | 3;
  negativeMarkingAllowed: boolean;
  timer: "HIDDEN" | "SOFT" | "EXAM";
  showPercentages: boolean;
  leaderboardsAllowed: boolean;
  /** Player density: one card per screen vs. the exam palette. */
  playerLayout: "SINGLE_CARD" | "PALETTE_COLLAPSIBLE" | "EXAM_PALETTE";
};

export const STAGE_PRESETS: Record<LearningStage, StagePreset> = {
  FOUNDATION: {
    stage: "FOUNDATION",
    label: "Foundation",
    classRange: "Classes 3–5",
    diagnostic: { minQuestions: 8, maxQuestions: 12, maxMinutes: 15 },
    practiceSetSize: { min: 5, max: 8 },
    difficultyRange: { min: 1, max: 4 },
    startingDifficulty: 1,
    negativeMarkingAllowed: false,
    timer: "HIDDEN",
    showPercentages: false,
    leaderboardsAllowed: false,
    playerLayout: "SINGLE_CARD",
  },
  CONCEPTUAL: {
    stage: "CONCEPTUAL",
    label: "Conceptual Learning",
    classRange: "Classes 6–8",
    diagnostic: { minQuestions: 15, maxQuestions: 20, maxMinutes: 25 },
    practiceSetSize: { min: 8, max: 12 },
    difficultyRange: { min: 1, max: 5 },
    startingDifficulty: 2,
    negativeMarkingAllowed: false,
    timer: "SOFT",
    showPercentages: true,
    leaderboardsAllowed: true,
    playerLayout: "PALETTE_COLLAPSIBLE",
  },
  EXCELLENCE: {
    stage: "EXCELLENCE",
    label: "Academic Excellence",
    classRange: "Classes 9–12",
    diagnostic: { minQuestions: 20, maxQuestions: 30, maxMinutes: 40 },
    practiceSetSize: { min: 10, max: 15 },
    difficultyRange: { min: 1, max: 5 },
    startingDifficulty: 2,
    negativeMarkingAllowed: true,
    timer: "EXAM",
    showPercentages: true,
    leaderboardsAllowed: true,
    playerLayout: "EXAM_PALETTE",
  },
};

export function presetForClass(classLevel: number): StagePreset {
  return STAGE_PRESETS[stageForClass(classLevel)];
}

/** Streams apply to Classes 11–12 only; they are subject sets, not separate engines. */
export const STREAMS = [
  { value: "PCM", label: "Science — PCM (Physics, Chemistry, Maths)" },
  { value: "PCB", label: "Science — PCB (Physics, Chemistry, Biology)" },
  { value: "PCMB", label: "Science — PCMB" },
  { value: "COMMERCE", label: "Commerce" },
  { value: "HUMANITIES", label: "Humanities / Arts" },
  { value: "OTHER", label: "Other combination" },
] as const;
export type Stream = (typeof STREAMS)[number]["value"];
export const STREAM_VALUES = STREAMS.map((s) => s.value) as [Stream, ...Stream[]];

export function streamApplies(classLevel: number): boolean {
  return classLevel >= 11;
}

/** Interface languages we can actually serve today. Extend as content arrives. */
export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hi", label: "हिन्दी (Hindi)" },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["value"];
export const LANGUAGE_VALUES = LANGUAGES.map((l) => l.value) as [LanguageCode, ...LanguageCode[]];

/** Optional competitive-exam tracks — opt-in only, Classes 9–12 (§B2). */
export const EXAM_TRACKS = [
  { value: "JEE", label: "JEE (Engineering)" },
  { value: "NEET", label: "NEET (Medical)" },
  { value: "OLYMPIAD", label: "Olympiads" },
  { value: "NTSE", label: "NTSE / scholarship exams" },
  { value: "CUET", label: "CUET" },
] as const;
export type ExamTrack = (typeof EXAM_TRACKS)[number]["value"];
export const EXAM_TRACK_VALUES = EXAM_TRACKS.map((t) => t.value) as [ExamTrack, ...ExamTrack[]];

export function examTracksApply(classLevel: number): boolean {
  return classLevel >= 9;
}

export function classLabel(classLevel: number): string {
  return `Class ${classLevel}`;
}
