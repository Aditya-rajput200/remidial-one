import { describe, expect, it } from "vitest";
import { evaluateGate, countWords, type GateInput, type QualitySignals } from "@/lib/seo/quality";

const richSignals: QualitySignals = {
  words: 900,
  sections: ["syllabus", "learning-gaps", "mentors", "fees", "faqs"],
  internalLinks: 6,
  leadForm: true,
  feeRange: true,
  realMentors: 2,
};

const base: GateInput = {
  path: "/online-tuition/class-10/maths",
  family: "tuition-class-subject",
  enforcement: "strict",
  signals: richSignals,
  primaryKeyword: "online maths tuition for class 10",
  title: "Online Maths Tuition for Class 10 — 1-to-1",
  description: "One-to-one online maths tuition for Class 10 with a learning-gap assessment, real mentors and transparent fees.",
  redirected: false,
};

describe("evaluateGate", () => {
  it("passes a complete strict money page", () => {
    expect(evaluateGate(base)).toEqual({ indexable: true, failures: [], pending: [] });
  });

  it("blocks a strict tuition page with no fees and no real mentor", () => {
    const v = evaluateGate({ ...base, signals: { ...richSignals, feeRange: false, realMentors: 0 } });
    expect(v.indexable).toBe(false);
    expect(v.failures.map((f) => f.rule)).toEqual(expect.arrayContaining(["fee-range", "real-mentor"]));
  });

  it("lists missing fee/mentor data as pending (not a page issue) on a live legacy page", () => {
    const v = evaluateGate({ ...base, enforcement: "legacy", signals: { ...richSignals, feeRange: false, realMentors: 0 } });
    expect(v.indexable).toBe(true);
    expect(v.failures).toEqual([]);
    expect(v.pending.map((f) => f.rule)).toEqual(["fee-range", "real-mentor"]);
  });

  it("still reports real content problems on a legacy page, without blocking", () => {
    const v = evaluateGate({ ...base, enforcement: "legacy", signals: { ...richSignals, words: 120 } });
    expect(v.indexable).toBe(true);
    expect(v.failures.map((f) => f.rule)).toContain("word-count");
    expect(v.failures.every((f) => !f.blocking)).toBe(true);
  });

  it("always blocks a redirected path, even on legacy pages", () => {
    const v = evaluateGate({ ...base, enforcement: "legacy", redirected: true });
    expect(v.indexable).toBe(false);
    expect(v.failures.find((f) => f.rule === "not-redirected")?.blocking).toBe(true);
  });

  it("flags keyword cannibalization", () => {
    const v = evaluateGate({ ...base, duplicateKeywordWith: ["/online-tuition/maths"] });
    expect(v.failures.map((f) => f.rule)).toContain("cannibalization");
    expect(v.indexable).toBe(false);
  });

  it("requires local data on city pages (a city name swap is not enough)", () => {
    const v = evaluateGate({ ...base, family: "tuition-city", signals: { ...richSignals, sections: ["faqs", "comparison", "process", "fees", "mentors"] } });
    expect(v.failures.map((f) => f.rule)).toContain("section:local-facts");
  });

  it("does not gate hand-written static pages beyond the universal rules", () => {
    const v = evaluateGate({ ...base, family: "static", signals: undefined, primaryKeyword: undefined });
    expect(v).toEqual({ indexable: true, failures: [], pending: [] });
  });
});

describe("countWords", () => {
  it("counts across strings and arrays, ignoring empties", () => {
    expect(countWords("two words", ["three more words", ""], undefined, null)).toBe(5);
  });
});
