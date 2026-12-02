/**
 * Topic mastery 1–5 (docs/class-3-12-assessment-ecosystem.md §B5). Pure and
 * deterministic: the level is *replayed* from the full evidence history every
 * time, so re-evaluated or corrected answers never count twice and the
 * result never depends on the order recomputes happened in.
 *
 * Rules (product rules 5 & 6):
 * - Only trusted evidence comes in (the caller filters).
 * - Promotion past level 2 needs evidence on ≥ 2 different days — one great
 *   test never makes a student "Advanced".
 * - Demotion needs two consecutive study days below the current level, and
 *   drops at most one level per day — one bad day never sinks a student.
 * - Level 5 additionally needs a retention check: a correct answer ≥ 7 days
 *   after reaching level 4.
 */

export type Evidence = {
  occurredAt: number; // ms epoch
  difficultyLevel: number; // 1..5
  credit: number; // 0..1
};

export type MasteryResult = {
  level: 1 | 2 | 3 | 4 | 5;
  score: number; // 0..1, recency- and difficulty-weighted
  evidenceCount: number;
  distinctDays: number;
  lastEvidenceAt: number | null;
  nextReviewAt: number | null;
  reachedLevelAt: number | null;
};

export const MASTERY_LEVELS = [
  { level: 1, name: "Foundation", meaning: "Needs help with the basic ideas" },
  { level: 2, name: "Conceptual", meaning: "Understands the basic idea" },
  { level: 3, name: "Application", meaning: "Can apply it independently" },
  { level: 4, name: "Advanced", meaning: "Solves challenging, unfamiliar problems" },
  { level: 5, name: "Mastery", meaning: "Strong understanding that has stuck" },
] as const;

const DAY_MS = 86_400_000;
const HALF_LIFE_DAYS = 30;
/** Days until the next revision, by level (index = level). */
export const REVIEW_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
const CORRECT = 0.8;
/** India Standard Time: a "study day" is a local calendar day. */
export const DEFAULT_TZ_OFFSET_MINUTES = 330;

export function dayKey(ms: number, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES): number {
  return Math.floor((ms + tzOffsetMinutes * 60_000) / DAY_MS);
}

export function evidenceWeight(e: Evidence, nowMs: number): number {
  const ageDays = Math.max(0, (nowMs - e.occurredAt) / DAY_MS);
  return Math.pow(0.5, ageDays / HALF_LIFE_DAYS) * (0.6 + 0.2 * Math.min(5, Math.max(1, e.difficultyLevel)));
}

export function weightedScore(evidence: Evidence[], nowMs: number): number {
  let num = 0;
  let den = 0;
  for (const e of evidence) {
    const w = evidenceWeight(e, nowMs);
    num += w * Math.min(1, Math.max(0, e.credit));
    den += w;
  }
  return den > 0 ? num / den : 0;
}

type GateInput = {
  evidence: Evidence[];
  nowMs: number;
  tz: number;
  prerequisiteMinLevel: number | null;
  reachedLevel4At: number | null;
};

/** Highest level whose gates all pass for this evidence (ignores hysteresis). */
export function gateLevel(input: GateInput): 1 | 2 | 3 | 4 | 5 {
  const { evidence, nowMs, tz } = input;
  if (!evidence.length) return 1;
  const score = weightedScore(evidence, nowMs);
  const days = new Set(evidence.map((e) => dayKey(e.occurredAt, tz))).size;
  const correctAtLeast = (difficulty: number) => evidence.filter((e) => e.difficultyLevel >= difficulty && e.credit >= CORRECT).length;

  if (!(score >= 0.55 && evidence.length >= 4)) return 1;
  if (!(score >= 0.65 && correctAtLeast(3) >= 3 && days >= 2)) return 2;
  const prereqOk = input.prerequisiteMinLevel === null || input.prerequisiteMinLevel >= 3;
  if (!(score >= 0.75 && correctAtLeast(4) >= 2 && prereqOk)) return 3;
  const retained =
    input.reachedLevel4At !== null &&
    score >= 0.8 &&
    evidence.some((e) => e.credit >= CORRECT && e.occurredAt - input.reachedLevel4At! >= 7 * DAY_MS);
  return retained ? 5 : 4;
}

export function computeMastery(
  rawEvidence: Evidence[],
  options: { nowMs: number; prerequisiteMinLevel?: number | null; tzOffsetMinutes?: number },
): MasteryResult {
  const tz = options.tzOffsetMinutes ?? DEFAULT_TZ_OFFSET_MINUTES;
  const evidence = [...rawEvidence].sort((a, b) => a.occurredAt - b.occurredAt);
  const prerequisiteMinLevel = options.prerequisiteMinLevel ?? null;
  if (!evidence.length) {
    return { level: 1, score: 0, evidenceCount: 0, distinctDays: 0, lastEvidenceAt: null, nextReviewAt: null, reachedLevelAt: null };
  }

  // Replay day by day.
  const days = [...new Set(evidence.map((e) => dayKey(e.occurredAt, tz)))].sort((a, b) => a - b);
  let level: 1 | 2 | 3 | 4 | 5 = 1;
  let reachedLevelAt: number | null = null;
  let reachedLevel4At: number | null = null;
  let belowStreak = 0;

  for (const day of days) {
    const upTo = evidence.filter((e) => dayKey(e.occurredAt, tz) <= day);
    const endOfDay = Math.max(...upTo.map((e) => e.occurredAt));
    const candidate = gateLevel({ evidence: upTo, nowMs: endOfDay, tz, prerequisiteMinLevel, reachedLevel4At });
    if (candidate > level) {
      level = candidate;
      reachedLevelAt = endOfDay;
      belowStreak = 0;
    } else if (candidate < level) {
      belowStreak += 1;
      if (belowStreak >= 2) {
        level = (level - 1) as 1 | 2 | 3 | 4;
        reachedLevelAt = endOfDay;
        belowStreak = 0;
      }
    } else {
      belowStreak = 0;
    }
    if (level >= 4 && reachedLevel4At === null) reachedLevel4At = endOfDay;
    if (level < 4) reachedLevel4At = null;
  }

  const last = evidence[evidence.length - 1];
  const lastDay = dayKey(last.occurredAt, tz);
  const lastSession = evidence.filter((e) => dayKey(e.occurredAt, tz) === lastDay);
  const lastSessionAvg = lastSession.reduce((s, e) => s + e.credit, 0) / lastSession.length;
  // A shaky last session pulls the next revision closer.
  const interval = REVIEW_INTERVAL_DAYS[level] * (lastSessionAvg < 0.5 ? 0.5 : 1);

  return {
    level,
    score: Math.round(weightedScore(evidence, options.nowMs) * 10_000) / 10_000,
    evidenceCount: evidence.length,
    distinctDays: days.length,
    lastEvidenceAt: last.occurredAt,
    nextReviewAt: last.occurredAt + Math.max(1, interval) * DAY_MS,
    reachedLevelAt,
  };
}

/** Mastery level → the difficulty a fresh practice item should target (start just inside the comfort zone). */
export function targetDifficultyForMastery(level: number, purpose: "practice" | "remedial" | "revision"): number {
  if (purpose === "remedial") return Math.max(1, level - 1);
  return Math.min(5, Math.max(1, level));
}
