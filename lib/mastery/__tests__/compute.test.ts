import { describe, expect, it } from "vitest";
import { computeMastery, gateLevel, targetDifficultyForMastery, weightedScore, type Evidence } from "@/lib/mastery/compute";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 6); // 11:30 IST
const at = (day: number, minute = 0) => T0 + day * DAY + minute * 60_000;
const ev = (day: number, difficultyLevel: number, credit: number, minute = 0): Evidence => ({ occurredAt: at(day, minute), difficultyLevel, credit });
const session = (day: number, items: [number, number][]) => items.map(([d, c], i) => ev(day, d, c, i));

describe("mastery", () => {
  it("starts at Foundation with no evidence", () => {
    expect(computeMastery([], { nowMs: at(0) })).toMatchObject({ level: 1, score: 0, evidenceCount: 0, nextReviewAt: null });
  });

  it("never promotes past Conceptual on a single (perfect) day", () => {
    const perfect = session(0, [[3, 1], [3, 1], [4, 1], [4, 1], [5, 1], [3, 1]]);
    expect(computeMastery(perfect, { nowMs: at(0, 30) }).level).toBe(2);
  });

  it("reaches Application and Advanced only across days", () => {
    const evidence = [...session(0, [[3, 1], [3, 1], [3, 1], [4, 1]]), ...session(2, [[4, 1], [3, 1]])];
    const r = computeMastery(evidence, { nowMs: at(2, 30) });
    expect(r.level).toBe(4);
    expect(r.distinctDays).toBe(2);
  });

  it("needs a retention check a week after Advanced for Mastery", () => {
    const base = [...session(0, [[3, 1], [3, 1], [3, 1], [4, 1]]), ...session(2, [[4, 1], [3, 1]])];
    expect(computeMastery([...base, ev(5, 4, 1)], { nowMs: at(5, 10) }).level).toBe(4);
    expect(computeMastery([...base, ev(10, 4, 1)], { nowMs: at(10, 10) }).level).toBe(5);
  });

  it("holds Advanced back when prerequisites are weak", () => {
    const evidence = [...session(0, [[3, 1], [3, 1], [3, 1], [4, 1]]), ...session(2, [[4, 1], [3, 1]])];
    expect(computeMastery(evidence, { nowMs: at(2, 30), prerequisiteMinLevel: 2 }).level).toBe(3);
    expect(computeMastery(evidence, { nowMs: at(2, 30), prerequisiteMinLevel: 3 }).level).toBe(4);
  });

  it("does not demote on one bad day, and drops one level after two", () => {
    const good = [...session(0, [[3, 1], [3, 1], [3, 1], [4, 1]]), ...session(2, [[4, 1], [3, 1]])];
    const bad = (day: number) => session(day, Array.from({ length: 12 }, () => [3, 0] as [number, number]));
    expect(computeMastery([...good, ...bad(3)], { nowMs: at(3, 30) }).level).toBe(4);
    expect(computeMastery([...good, ...bad(3), ...bad(4)], { nowMs: at(4, 30) }).level).toBe(3);
  });

  it("is idempotent and order-independent (replay, never increment)", () => {
    const evidence = [...session(0, [[2, 1], [3, 0.5], [3, 1], [2, 1]]), ...session(1, [[3, 1], [3, 1]])];
    const a = computeMastery(evidence, { nowMs: at(1, 30) });
    const b = computeMastery([...evidence].reverse(), { nowMs: at(1, 30) });
    expect(a).toEqual(b);
  });

  it("weights recent and harder evidence more", () => {
    const old = [ev(0, 2, 0)];
    const recentHard = [ev(60, 5, 1)];
    expect(weightedScore([...old, ...recentHard], at(60))).toBeGreaterThan(0.8);
  });

  it("schedules sooner revision after a shaky last session", () => {
    const steady = computeMastery(session(0, [[2, 1], [2, 1], [2, 1], [2, 1]]), { nowMs: at(0, 10) });
    const shaky = computeMastery([...session(0, [[2, 1], [2, 1], [2, 1], [2, 1]]), ...session(0, [[2, 0], [2, 0], [2, 0], [2, 0], [2, 0]]).map((e) => ({ ...e, occurredAt: e.occurredAt + 60_000 * 30 }))], { nowMs: at(0, 50) });
    expect(steady.nextReviewAt! - steady.lastEvidenceAt!).toBe(3 * DAY);
    expect(shaky.level).toBe(1);
    expect(shaky.nextReviewAt! - shaky.lastEvidenceAt!).toBe(1 * DAY);
  });

  it("maps mastery to a starting difficulty", () => {
    expect(targetDifficultyForMastery(1, "remedial")).toBe(1);
    expect(targetDifficultyForMastery(3, "remedial")).toBe(2);
    expect(targetDifficultyForMastery(4, "practice")).toBe(4);
  });

  it("gate helper requires enough items before Conceptual", () => {
    expect(gateLevel({ evidence: session(0, [[2, 1], [2, 1], [2, 1]]), nowMs: at(0, 5), tz: 330, prerequisiteMinLevel: null, reachedLevel4At: null })).toBe(1);
  });
});
