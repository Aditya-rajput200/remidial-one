import { rubricSchema, type Rubric } from "@/lib/validation/question";

/**
 * The gate between an AI model's grading output and the educator queue
 * (§B9, brief §10). Pure. The AI never finalizes anything; this decides only
 * (a) what draft, if any, the educator sees and (b) why the item is queued:
 * - NO_RUBRIC       the version has no valid rubric (the AI can still suggest
 *                   an overall mark, but nothing is rubric-checked);
 * - UNREADABLE      the model says it couldn't read the (handwritten) answer —
 *                   no marks are suggested at all;
 * - LOW_CONFIDENCE  malformed/over-max criteria, totals that don't add up, or
 *                   confidence below the threshold;
 * - AI_DRAFT        a valid, confident, rubric-consistent draft.
 * Marks are clamped per criterion and never exceed the maximum.
 */

export const CONFIDENCE_THRESHOLD = 0.75;

export type QueueReason = "NO_RUBRIC" | "UNREADABLE" | "LOW_CONFIDENCE" | "AI_DRAFT";

export type GateResult = {
  queueReason: QueueReason;
  suggestedMarks: number | null;
  criteria: { id: string; marks: number; max: number; evidence: string }[] | null;
  confidence: number | null;
  readability: "CLEAR" | "PARTIAL" | "UNREADABLE" | null;
  problems: string[];
};

type RawOutput = {
  suggestedMarks?: unknown;
  criteria?: unknown;
  confidence?: unknown;
  readability?: unknown;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function gateAiEvaluation(raw: RawOutput, rubricInput: unknown, maxMarks: number): GateResult {
  const problems: string[] = [];
  const confidence = typeof raw.confidence === "number" && raw.confidence >= 0 && raw.confidence <= 1 ? raw.confidence : null;
  const readability =
    raw.readability === "CLEAR" || raw.readability === "PARTIAL" || raw.readability === "UNREADABLE" ? raw.readability : null;

  if (readability === "UNREADABLE") {
    return { queueReason: "UNREADABLE", suggestedMarks: null, criteria: null, confidence, readability, problems: ["The answer couldn't be read."] };
  }

  const rubric = rubricSchema.safeParse(rubricInput);
  if (!rubric.success) {
    const overall = typeof raw.suggestedMarks === "number" && Number.isFinite(raw.suggestedMarks) ? round2(Math.min(maxMarks, Math.max(0, raw.suggestedMarks))) : null;
    return { queueReason: "NO_RUBRIC", suggestedMarks: overall, criteria: null, confidence, readability, problems: ["No marking rubric on this question."] };
  }

  const r: Rubric = rubric.data;
  const rawCriteria = Array.isArray(raw.criteria) ? (raw.criteria as { id?: unknown; marks?: unknown; evidence?: unknown }[]) : [];
  const byId = new Map(rawCriteria.map((c) => [String(c?.id ?? ""), c]));
  const criteria = r.criteria.map((c) => {
    const got = byId.get(c.id);
    let marks = typeof got?.marks === "number" && Number.isFinite(got.marks) ? got.marks : NaN;
    if (Number.isNaN(marks)) problems.push(`No marks for “${c.description}”.`);
    else if (marks < 0 || marks > c.maxMarks) problems.push(`Marks for “${c.description}” were outside 0–${c.maxMarks}.`);
    marks = Number.isNaN(marks) ? 0 : Math.min(c.maxMarks, Math.max(0, marks));
    return { id: c.id, marks: round2(marks), max: c.maxMarks, evidence: typeof got?.evidence === "string" ? got.evidence.slice(0, 500) : "" };
  });
  const unknown = rawCriteria.filter((c) => !r.criteria.some((rc) => rc.id === String(c?.id ?? "")));
  if (unknown.length) problems.push("The model returned criteria that aren't in the rubric.");

  const total = round2(Math.min(maxMarks, criteria.reduce((s, c) => s + c.marks, 0)));
  if (typeof raw.suggestedMarks === "number" && Math.abs(raw.suggestedMarks - total) > 0.01) {
    problems.push("The overall mark didn't match the criteria.");
  }
  if (confidence === null) problems.push("No confidence reported.");
  else if (confidence < CONFIDENCE_THRESHOLD) problems.push(`Low confidence (${Math.round(confidence * 100)}%).`);
  if (readability === "PARTIAL") problems.push("Parts of the answer were hard to read.");

  return {
    queueReason: problems.length ? "LOW_CONFIDENCE" : "AI_DRAFT",
    suggestedMarks: total,
    criteria,
    confidence,
    readability,
    problems,
  };
}

/** Educator-entered per-criterion marks: each within its criterion max, summing to the final mark. */
export function validateRubricScores(rubricInput: unknown, scores: { id: string; marks: number }[], finalMarks: number): string | null {
  const rubric = rubricSchema.safeParse(rubricInput);
  if (!rubric.success) return "This question has no rubric to score against.";
  for (const c of rubric.data.criteria) {
    const s = scores.find((x) => x.id === c.id);
    if (!s) return `Missing marks for “${c.description}”.`;
    if (s.marks < 0 || s.marks > c.maxMarks) return `“${c.description}” must be 0–${c.maxMarks}.`;
  }
  if (scores.some((s) => !rubric.data.criteria.some((c) => c.id === s.id))) return "Unknown rubric criterion.";
  const sum = round2(scores.reduce((t, s) => t + s.marks, 0));
  if (Math.abs(sum - finalMarks) > 0.01) return `Criteria add up to ${sum}, but the final mark is ${finalMarks}.`;
  return null;
}
