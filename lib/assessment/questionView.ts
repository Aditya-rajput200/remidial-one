/**
 * What a student saw and is scored against = the pinned QuestionVersion,
 * overlaid on the Question head (Phase 3b). The head supplies identity and
 * placement (subject/chapter/topic) — those may be re-classified later without
 * changing the student's question. Attempts that predate versioning (no
 * version) fall back to the head, exactly as before.
 *
 * Pure; every attempt/result/evaluation reader goes through this rather than
 * reading `question.content` directly.
 */

type VersionLike = {
  type: string;
  text: string;
  content: unknown;
  media: unknown;
  hint: string | null;
  explanation: string | null;
  workedSolution?: string | null;
  rubric?: unknown;
  markingScheme?: unknown;
  difficulty: string;
  difficultyLevel?: number;
  cognitiveLevel: string;
  skills: string[];
  estimatedTimeSeconds: number;
  versionNo?: number;
  id?: string;
  passageTitle?: string | null;
  passage?: string | null;
};

export function effectiveQuestion<Q extends VersionLike & { id: string }>(
  question: Q,
  version: VersionLike | null | undefined,
): Q & {
  versionId: string | null;
  versionNo: number | null;
  rubric: unknown;
  markingScheme: unknown;
  workedSolution: string | null;
  passageTitle: string | null;
  passage: string | null;
} {
  if (!version) {
    return { ...question, versionId: null, versionNo: null, rubric: null, markingScheme: null, workedSolution: null, passageTitle: null, passage: null };
  }
  return {
    ...question,
    type: version.type,
    text: version.text,
    content: version.content,
    media: version.media,
    hint: version.hint,
    explanation: version.explanation,
    difficulty: version.difficulty,
    difficultyLevel: version.difficultyLevel ?? question.difficultyLevel,
    cognitiveLevel: version.cognitiveLevel,
    skills: version.skills,
    estimatedTimeSeconds: version.estimatedTimeSeconds,
    versionId: version.id ?? null,
    versionNo: version.versionNo ?? null,
    rubric: version.rubric ?? null,
    markingScheme: version.markingScheme ?? null,
    workedSolution: version.workedSolution ?? null,
    passageTitle: version.passageTitle ?? null,
    passage: version.passage ?? null,
  };
}

/** Negative marks only apply when the assessment's scheme switches them on (G10). */
export function effectiveNegativeMarks(negativeMarks: number, negativeMarkingEnabled: boolean): number {
  return negativeMarkingEnabled ? negativeMarks : 0;
}
