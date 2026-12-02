import { describe, expect, it } from "vitest";
import {
  allocateTopicSlots,
  apportion,
  levelsForCount,
  orderForPresentation,
  selectQuestions,
  type Candidate,
  type SelectionSpec,
} from "@/lib/assessment/generate/selector";
import { centredMix, durationMinutesFor, generateRequestSchema, resolveBlueprint } from "@/lib/assessment/generate/blueprint";

const NOW = Date.UTC(2026, 11, 2);
const DAY = 86_400_000;

function cand(id: string, topicId: string, level: number, extra: Partial<Candidate> = {}): Candidate {
  return {
    questionId: id,
    versionId: `v-${id}`,
    topicId,
    objectiveIds: [],
    difficultyLevel: level,
    type: "MCQ",
    variantGroupId: null,
    estimatedTimeSeconds: 60,
    defaultMarks: 1,
    exposure: 0,
    lastSeenAt: null,
    ...extra,
  };
}

const spec = (over: Partial<SelectionSpec> = {}): SelectionSpec => ({
  count: 4,
  topicIds: ["t1", "t2"],
  difficultyMix: { 2: 1, 3: 1 },
  seed: "seed-1",
  nowMs: NOW,
  ...over,
});

const pool = [
  cand("a", "t1", 2), cand("b", "t1", 3), cand("c", "t1", 4),
  cand("d", "t2", 2), cand("e", "t2", 3), cand("f", "t2", 5),
  cand("x", "other", 3),
];

describe("apportionment helpers", () => {
  it("apportions with largest remainders and conserves the total", () => {
    const out = apportion(10, [["a", 1], ["b", 1], ["c", 1]]);
    expect([...out.values()].reduce((s, n) => s + n, 0)).toBe(10);
    expect(out.get("a")).toBe(4);
  });
  it("turns a mix into ascending levels", () => {
    expect(levelsForCount(4, { 1: 1, 3: 1 })).toEqual([1, 1, 3, 3]);
    expect(levelsForCount(3, { 2: 0.6, 1: 0.2, 3: 0.2 })).toEqual([1, 2, 2]); // 1.8 / 0.6 / 0.6 → largest remainders favour level 2
  });
  it("redistributes slots away from topics that run out", () => {
    const slots = allocateTopicSlots(6, ["t1", "t2"], new Map([["t1", 1], ["t2", 10]]));
    expect(slots.get("t1")).toBe(1);
    expect(slots.get("t2")).toBe(5);
  });
});

describe("selectQuestions", () => {
  it("is deterministic for the same seed", () => {
    const a = selectQuestions(pool, spec()).picks.map((p) => p.candidate.questionId);
    const b = selectQuestions(pool, spec()).picks.map((p) => p.candidate.questionId);
    expect(a).toEqual(b);
  });
  it("never leaves the requested topics (scope)", () => {
    const { picks } = selectQuestions(pool, spec({ count: 10 }));
    expect(picks.every((p) => p.candidate.topicId !== "other")).toBe(true);
  });
  it("spreads coverage across topics and never repeats a question", () => {
    const { picks } = selectQuestions(pool, spec());
    const ids = picks.map((p) => p.candidate.questionId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(picks.filter((p) => p.candidate.topicId === "t1")).toHaveLength(2);
    expect(picks.filter((p) => p.candidate.topicId === "t2")).toHaveLength(2);
  });
  it("matches target difficulty when it can", () => {
    const { picks } = selectQuestions(pool, spec());
    expect(picks.every((p) => p.candidate.difficultyLevel === p.targetLevel)).toBe(true);
    expect(picks.every((p) => p.reasonCode === "COVERAGE")).toBe(true);
  });
  it("falls back to the nearest level and says so", () => {
    const { picks } = selectQuestions([cand("q", "t1", 4)], spec({ count: 1, topicIds: ["t1"], difficultyMix: { 2: 1 } }));
    expect(picks[0].reasonCode).toBe("FALLBACK_DIFFICULTY");
  });
  it("avoids recently seen questions while alternatives exist, and labels revisits", () => {
    const seen = [cand("old", "t1", 3, { lastSeenAt: NOW - 2 * DAY }), cand("new", "t1", 3)];
    expect(selectQuestions(seen, spec({ count: 1, topicIds: ["t1"], difficultyMix: { 3: 1 } })).picks[0].candidate.questionId).toBe("new");
    const both = selectQuestions(seen, spec({ count: 2, topicIds: ["t1"], difficultyMix: { 3: 1 } })).picks;
    expect(both.find((p) => p.candidate.questionId === "old")?.reasonCode).toBe("REVISIT");
  });
  it("treats a variant group as one question", () => {
    const variants = [cand("v1", "t1", 3, { variantGroupId: "g" }), cand("v2", "t1", 3, { variantGroupId: "g" }), cand("z", "t1", 3)];
    const { picks, shortfall } = selectQuestions(variants, spec({ count: 3, topicIds: ["t1"], difficultyMix: { 3: 1 } }));
    expect(picks).toHaveLength(2);
    expect(shortfall).toBe(1);
  });
  it("prefers a question that covers a not-yet-tested objective", () => {
    const obj = [cand("o1", "t1", 3, { objectiveIds: ["LO1"] }), cand("o2", "t1", 3, { objectiveIds: ["LO1"] }), cand("o3", "t1", 3, { objectiveIds: ["LO2"] })];
    const { picks } = selectQuestions(obj, spec({ count: 2, topicIds: ["t1"], difficultyMix: { 3: 1 } }));
    expect(new Set(picks.flatMap((p) => p.candidate.objectiveIds))).toEqual(new Set(["LO1", "LO2"]));
  });
  it("reports a shortfall instead of padding", () => {
    expect(selectQuestions(pool, spec({ count: 20 })).shortfall).toBe(14);
  });
  it("returns nothing for an empty pool", () => {
    expect(selectQuestions([], spec())).toEqual({ picks: [], shortfall: 4 });
  });
  it("orders a gentle ramp, easiest first", () => {
    const ordered = orderForPresentation(selectQuestions(pool, spec({ count: 6, difficultyMix: { 2: 1, 3: 1, 4: 1, 5: 1 } })).picks, ["t1", "t2"]);
    const levels = ordered.map((p) => p.candidate.difficultyLevel);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });
});

describe("blueprints", () => {
  it("validates kind-specific requirements", () => {
    expect(generateRequestSchema.safeParse({ kind: "PRACTICE", subjectId: "s" }).success).toBe(false);
    expect(generateRequestSchema.safeParse({ kind: "CHAPTER", subjectId: "s", chapterIds: ["a", "b"] }).success).toBe(false);
    expect(generateRequestSchema.safeParse({ kind: "FULL_SYLLABUS", subjectId: "s" }).success).toBe(true);
  });
  it("defaults practice to practice mode at the stage's starting level", () => {
    const bp = resolveBlueprint(generateRequestSchema.parse({ kind: "PRACTICE", subjectId: "s", topicIds: ["t"] }), "FOUNDATION");
    expect(bp.mode).toBe("PRACTICE");
    expect(bp.count).toBe(7); // midpoint of 5–8, rounded
    expect(Object.keys(bp.difficultyMix).map(Number).every((l) => l <= 2)).toBe(true);
  });
  it("uses a balanced, formal mix for full-syllabus tests", () => {
    const bp = resolveBlueprint(generateRequestSchema.parse({ kind: "FULL_SYLLABUS", subjectId: "s" }), "EXCELLENCE");
    expect(bp.mode).toBe("FORMAL");
    expect(bp.count).toBe(25);
    expect(bp.difficultyMix[5]).toBeGreaterThan(0);
  });
  it("clips a centred mix to the stage range", () => {
    expect(centredMix(5, "FOUNDATION")).toEqual({ 4: 1 });
  });
  it("sizes durations generously and in 5-minute steps", () => {
    expect(durationMinutesFor([60, 60, 60], 1.5)).toBe(10);
    expect(durationMinutesFor(Array(20).fill(90), 1.5)).toBe(45);
  });
});
