import {
  questionContentSchemas,
  answerResponseSchemas,
  markingSchemeSchema,
  type MarkingScheme,
  type QuestionTypeKey,
} from "@/lib/validation/question";

/**
 * Pure, DB-free scoring engine — mirrors the separation in
 * lib/stats/studentStats.ts (aggregation logic decoupled from Prisma).
 * `marks`/`negativeMarks` come from the AssessmentModuleQuestion the answer
 * was attempted under (per-use override), not Question.defaultMarks.
 */

export type ScoringResult = {
  autoScored: boolean;
  isCorrect: boolean | null;
  /** Null only for a subjective question awaiting manual evaluation. */
  marksObtained: number | null;
};

const SUBJECTIVE_TYPES: ReadonlySet<QuestionTypeKey> = new Set(["SHORT_ANSWER", "LONG_ANSWER", "IMAGE_ANSWER"]);

export function isSubjectiveType(type: QuestionTypeKey): boolean {
  return SUBJECTIVE_TYPES.has(type);
}

/** −|n|, but a plain 0 (not −0) when there's no penalty, so stored marks never read "-0". */
function penalty(negativeMarks: number): number {
  return negativeMarks ? -Math.abs(negativeMarks) : 0;
}

function finalize(isCorrect: boolean, marks: number, negativeMarks: number): ScoringResult {
  return { autoScored: true, isCorrect, marksObtained: isCorrect ? marks : penalty(negativeMarks) };
}

/**
 * Partial-credit outcome. Full credit = correct; any credit in (0,1) earns
 * that fraction of the marks with no penalty; zero credit is a wrong answer
 * and takes the negative marks (which the caller has already zeroed when the
 * assessment doesn't use negative marking).
 */
function finalizeFraction(fraction: number, marks: number, negativeMarks: number): ScoringResult {
  if (fraction >= 1) return { autoScored: true, isCorrect: true, marksObtained: marks };
  if (fraction <= 0) return { autoScored: true, isCorrect: false, marksObtained: penalty(negativeMarks) };
  return { autoScored: true, isCorrect: false, marksObtained: Math.round(marks * fraction * 100) / 100 };
}

/** Types whose parts are independent enough for partial credit, and their default when no scheme is set. */
const PARTIAL_DEFAULTS: Partial<Record<QuestionTypeKey, MarkingScheme["partial"]>> = {
  MULTIPLE_CORRECT: "NONE",
  MATCH_FOLLOWING: "PROPORTIONAL", // pre-3b behaviour, kept for existing tests
  SEQUENCE: "NONE",
};

export function resolvePartialPolicy(type: QuestionTypeKey, rawScheme: unknown): MarkingScheme["partial"] {
  const fallback = PARTIAL_DEFAULTS[type];
  if (!fallback) return "NONE";
  const parsed = markingSchemeSchema.safeParse(rawScheme);
  return parsed.success ? parsed.data.partial : fallback;
}

/** Length of the longest common subsequence — "how many items are in the right relative order". */
export function longestCommonSubsequence(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function normalizeText(text: string, caseSensitive: boolean): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return caseSensitive ? trimmed : trimmed.toLowerCase();
}

/** Best-effort numeric parse for EQUATION comparison (e.g. "3/4" -> 0.75, "2x" left as NaN -> falls back to string match). */
function tryParseNumber(text: string): number | null {
  const cleaned = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) return Number(cleaned);
  const fraction = cleaned.match(/^(-?\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return null;
}

/**
 * `markingScheme` is the pinned QuestionVersion's scheme (Phase 3b); see
 * resolvePartialPolicy for defaults. `negativeMarks` must already be 0 when
 * the assessment has negative marking switched off — submitAttempt does that.
 */
export function scoreAnswer(
  type: QuestionTypeKey,
  rawContent: unknown,
  rawResponse: unknown,
  marks: number,
  negativeMarks: number,
  markingScheme?: unknown,
): ScoringResult {
  if (isSubjectiveType(type)) {
    return { autoScored: false, isCorrect: null, marksObtained: null };
  }
  const partial = resolvePartialPolicy(type, markingScheme);

  switch (type) {
    case "MCQ": {
      const content = questionContentSchemas.MCQ.parse(rawContent);
      const response = answerResponseSchemas.MCQ.parse(rawResponse);
      return finalize(content.correctOptionIds[0] === response.selectedOptionId, marks, negativeMarks);
    }
    case "MULTIPLE_CORRECT": {
      const content = questionContentSchemas.MULTIPLE_CORRECT.parse(rawContent);
      const response = answerResponseSchemas.MULTIPLE_CORRECT.parse(rawResponse);
      const correct = new Set(content.correctOptionIds);
      const selected = new Set(response.selectedOptionIds);
      const isCorrect = correct.size === selected.size && [...correct].every((id) => selected.has(id));
      if (partial === "NONE" || isCorrect) return finalize(isCorrect, marks, negativeMarks);
      // Each wrong pick cancels a right one, so ticking everything earns nothing.
      const hits = [...selected].filter((id) => correct.has(id)).length;
      const misses = selected.size - hits;
      return finalizeFraction(Math.max(0, (hits - misses) / correct.size), marks, negativeMarks);
    }
    case "TRUE_FALSE": {
      const content = questionContentSchemas.TRUE_FALSE.parse(rawContent);
      const response = answerResponseSchemas.TRUE_FALSE.parse(rawResponse);
      return finalize(content.correctAnswer === response.value, marks, negativeMarks);
    }
    case "FILL_BLANK": {
      const content = questionContentSchemas.FILL_BLANK.parse(rawContent);
      const response = answerResponseSchemas.FILL_BLANK.parse(rawResponse);
      const normalizedAnswer = normalizeText(response.text, content.caseSensitive);
      const isCorrect = content.acceptedAnswers.some((a) => normalizeText(a, content.caseSensitive) === normalizedAnswer);
      return finalize(isCorrect, marks, negativeMarks);
    }
    case "MATCH_FOLLOWING": {
      const content = questionContentSchemas.MATCH_FOLLOWING.parse(rawContent);
      const response = answerResponseSchemas.MATCH_FOLLOWING.parse(rawResponse);
      const correctByLeft = new Map(content.correctPairs.map((p) => [p.leftId, p.rightId]));
      const totalPairs = content.correctPairs.length;
      // Count each left item once, so repeating a correct pair can't inflate the score.
      const seenLeft = new Set<string>();
      const correctCount = response.pairs.filter((p) => {
        if (seenLeft.has(p.leftId)) return false;
        seenLeft.add(p.leftId);
        return correctByLeft.get(p.leftId) === p.rightId;
      }).length;
      const fraction = totalPairs > 0 ? correctCount / totalPairs : 0;
      if (partial === "NONE") return finalize(fraction === 1, marks, negativeMarks);
      // Pre-3b behaviour for PROPORTIONAL: a fully wrong matching scored 0, never negative.
      if (fraction <= 0) return { autoScored: true, isCorrect: false, marksObtained: 0 };
      return finalizeFraction(fraction, marks, negativeMarks);
    }
    case "NUMERICAL": {
      const content = questionContentSchemas.NUMERICAL.parse(rawContent);
      const response = answerResponseSchemas.NUMERICAL.parse(rawResponse);
      const isCorrect = Math.abs(response.value - content.correctValue) <= content.tolerance;
      return finalize(isCorrect, marks, negativeMarks);
    }
    case "EQUATION": {
      const content = questionContentSchemas.EQUATION.parse(rawContent);
      const response = answerResponseSchemas.EQUATION.parse(rawResponse);
      const expected = tryParseNumber(content.correctExpression);
      const actual = tryParseNumber(response.text);
      const isCorrect =
        expected !== null && actual !== null
          ? Math.abs(actual - expected) <= content.tolerance
          : normalizeText(response.text, false).replace(/\s/g, "") === normalizeText(content.correctExpression, false).replace(/\s/g, "");
      return finalize(isCorrect, marks, negativeMarks);
    }
    case "SEQUENCE": {
      const content = questionContentSchemas.SEQUENCE.parse(rawContent);
      const response = answerResponseSchemas.SEQUENCE.parse(rawResponse);
      const isCorrect =
        response.order.length === content.correctOrder.length && response.order.every((id, i) => id === content.correctOrder[i]);
      if (partial === "NONE" || isCorrect) return finalize(isCorrect, marks, negativeMarks);
      const valid = response.order.filter((id, i, all) => content.correctOrder.includes(id) && all.indexOf(id) === i);
      // (LCS − 1) / (n − 1): any single item is trivially "in order", so that
      // baseline earns nothing — a fully reversed list scores 0, not 1/n.
      const n = content.correctOrder.length;
      const lcs = longestCommonSubsequence(valid, content.correctOrder);
      return finalizeFraction(n > 1 ? Math.max(0, lcs - 1) / (n - 1) : 0, marks, negativeMarks);
    }
    default:
      throw new Error(`Unscoreable question type: ${type}`);
  }
}
