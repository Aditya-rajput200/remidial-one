import { describe, expect, it } from "vitest";
import { gateAiEvaluation, validateRubricScores, CONFIDENCE_THRESHOLD } from "@/lib/assessment/ai/rubricGate";
import { buildRecommendations, isWeak, type TopicRow } from "@/lib/mastery/recommend";
import { currentStreak, earnedBadges, setQualifies } from "@/lib/gamification/rules";
import { observedDifficultyLevel } from "@/lib/questionbank/quality";

const rubric = {
  criteria: [
    { id: "c1", description: "Formula", maxMarks: 1, keyPoints: [] },
    { id: "c2", description: "Working", maxMarks: 2, keyPoints: [] },
  ],
};

describe("AI rubric gate (phase 5)", () => {
  it("passes a confident, consistent draft", () => {
    const g = gateAiEvaluation({ criteria: [{ id: "c1", marks: 1 }, { id: "c2", marks: 1.5 }], suggestedMarks: 2.5, confidence: 0.9, readability: "CLEAR" }, rubric, 3);
    expect(g.queueReason).toBe("AI_DRAFT");
    expect(g.suggestedMarks).toBe(2.5);
  });
  it("clamps over-max criteria and flags them", () => {
    const g = gateAiEvaluation({ criteria: [{ id: "c1", marks: 5 }, { id: "c2", marks: 2 }], confidence: 0.95, readability: "CLEAR" }, rubric, 3);
    expect(g.suggestedMarks).toBe(3);
    expect(g.queueReason).toBe("LOW_CONFIDENCE");
  });
  it("flags low confidence, totals that don't add up, missing and unknown criteria", () => {
    expect(gateAiEvaluation({ criteria: [{ id: "c1", marks: 1 }, { id: "c2", marks: 2 }], suggestedMarks: 3, confidence: CONFIDENCE_THRESHOLD - 0.01, readability: "CLEAR" }, rubric, 3).queueReason).toBe("LOW_CONFIDENCE");
    expect(gateAiEvaluation({ criteria: [{ id: "c1", marks: 1 }, { id: "c2", marks: 2 }], suggestedMarks: 2, confidence: 0.9 }, rubric, 3).queueReason).toBe("LOW_CONFIDENCE");
    expect(gateAiEvaluation({ criteria: [{ id: "c1", marks: 1 }], confidence: 0.9 }, rubric, 3).queueReason).toBe("LOW_CONFIDENCE");
    expect(gateAiEvaluation({ criteria: [{ id: "c1", marks: 1 }, { id: "c2", marks: 1 }, { id: "x", marks: 1 }], confidence: 0.9 }, rubric, 3).problems.join(" ")).toMatch(/aren't in the rubric/);
  });
  it("never suggests marks for an unreadable answer", () => {
    expect(gateAiEvaluation({ readability: "UNREADABLE", suggestedMarks: 3 }, rubric, 3)).toMatchObject({ queueReason: "UNREADABLE", suggestedMarks: null });
  });
  it("labels missing rubrics but still clamps an overall suggestion", () => {
    expect(gateAiEvaluation({ suggestedMarks: 9 }, null, 3)).toMatchObject({ queueReason: "NO_RUBRIC", suggestedMarks: 3 });
  });
  it("validates educator rubric scores", () => {
    expect(validateRubricScores(rubric, [{ id: "c1", marks: 1 }, { id: "c2", marks: 2 }], 3)).toBeNull();
    expect(validateRubricScores(rubric, [{ id: "c1", marks: 1 }, { id: "c2", marks: 3 }], 4)).toMatch(/0–2/);
    expect(validateRubricScores(rubric, [{ id: "c1", marks: 1 }, { id: "c2", marks: 1 }], 3)).toMatch(/add up/);
    expect(validateRubricScores(rubric, [{ id: "c1", marks: 1 }], 1)).toMatch(/Missing/);
  });
});

const NOW = Date.UTC(2026, 11, 3);
const row = (o: Partial<TopicRow>): TopicRow => ({
  topicId: "t",
  topicName: "Fractions",
  chapterName: "Numbers",
  subjectId: "m",
  subjectName: "Maths",
  level: 2,
  score: 0.7,
  evidenceCount: 5,
  nextReviewAt: null,
  lastEvidenceAt: NOW - 86_400_000,
  ...o,
});

describe("recommendations (phase 4)", () => {
  const subjects = [{ subjectId: "m", subjectName: "Maths", syllabusReady: true }, { subjectId: "s", subjectName: "Science", syllabusReady: true }];
  it("suggests a diagnostic only where there is no evidence, revision when due, remedial when weak", () => {
    const recs = buildRecommendations(
      [row({ topicId: "due", nextReviewAt: NOW - 1 }), row({ topicId: "weak", level: 1, score: 0.3 })],
      subjects,
      NOW,
    );
    expect(recs.map((r) => r.kind)).toEqual(["REVISION", "REMEDIAL", "DIAGNOSTIC"]);
    expect(recs.find((r) => r.kind === "DIAGNOSTIC")?.subjectId).toBe("s");
    expect(recs.every((r) => r.reason.length > 0)).toBe(true);
  });
  it("needs at least 3 answers before calling a topic weak", () => {
    expect(isWeak(row({ level: 1, score: 0.1, evidenceCount: 2 }))).toBe(false);
    expect(isWeak(row({ level: 1, score: 0.1, evidenceCount: 3 }))).toBe(true);
  });
  it("ignores subjects whose syllabus isn't published", () => {
    expect(buildRecommendations([], [{ subjectId: "x", subjectName: "X", syllabusReady: false }], NOW)).toEqual([]);
  });
});

describe("gamification (phase 6)", () => {
  it("counts a streak that survives until a day is actually missed", () => {
    expect(currentStreak([10, 11, 12], 12)).toBe(3);
    expect(currentStreak([10, 11, 12], 13)).toBe(3);
    expect(currentStreak([10, 11, 12], 14)).toBe(0);
    expect(currentStreak([8, 10, 11], 11)).toBe(2);
  });
  it("does not reward guessing through a set", () => {
    expect(setQualifies(2, 100)).toBe(false);
    expect(setQualifies(10, 20)).toBe(false); // 2 s per answer
    expect(setQualifies(10, 60)).toBe(true);
  });
  it("awards badges from personal progress only", () => {
    expect(earnedBadges({ setsCompleted: 1, streak: 7, levelUps: 1, maxTopicLevel: 4, correctAwards: 60 })).toEqual([
      "FIRST_SET",
      "STREAK_3",
      "STREAK_7",
      "LEVEL_UP",
      "TOPIC_ADVANCED",
      "CORRECT_50",
    ]);
  });
});

describe("question quality (phase 7)", () => {
  it("bands observed difficulty by share correct", () => {
    expect([0.95, 0.8, 0.6, 0.4, 0.1].map(observedDifficultyLevel)).toEqual([1, 2, 3, 4, 5]);
  });
});
