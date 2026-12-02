import { describe, expect, it } from "vitest";
import { toResultQuestionDto, toStudentQuestionDto, scrambleSequenceItems } from "@/lib/assessment/dto";
import { seededShuffle } from "@/lib/assessment/shuffle";
import { questionContentSchemas } from "@/lib/validation/question";

/**
 * Phase 8 leak scan (brief §18 / product rule 3): for every question type,
 * a student-facing payload must not contain any answer-key field before the
 * result says answers may be shown. If someone adds a type or a key field
 * without updating lib/assessment/dto.ts, this fails.
 */
const KEY_FIELDS = ["correctOptionIds", "correctAnswer", "acceptedAnswers", "correctPairs", "correctValue", "correctExpression", "expectedAnswer", "rubric", "correctOrder", "workedSolution"];

const SAMPLE_CONTENT: Record<string, unknown> = {
  MCQ: { options: [{ id: "a", text: "1" }, { id: "b", text: "2" }], correctOptionIds: ["b"] },
  MULTIPLE_CORRECT: { options: [{ id: "a", text: "1" }, { id: "b", text: "2" }], correctOptionIds: ["a", "b"] },
  TRUE_FALSE: { correctAnswer: true },
  FILL_BLANK: { acceptedAnswers: ["Delhi"], caseSensitive: false },
  MATCH_FOLLOWING: {
    left: [{ id: "l1", text: "Dog" }, { id: "l2", text: "Cat" }],
    right: [{ id: "r1", text: "Bark" }, { id: "r2", text: "Meow" }],
    correctPairs: [{ leftId: "l1", rightId: "r1" }, { leftId: "l2", rightId: "r2" }],
  },
  SHORT_ANSWER: { expectedAnswer: "secret", rubric: "x" },
  LONG_ANSWER: { expectedAnswer: "secret", rubric: "x" },
  IMAGE_ANSWER: { instructions: "Draw it", rubric: "x" },
  NUMERICAL: { correctValue: 42, tolerance: 0 },
  EQUATION: { correctExpression: "3/4", tolerance: 0 },
  SEQUENCE: { items: [{ id: "a", text: "1st" }, { id: "b", text: "2nd" }, { id: "c", text: "3rd" }], correctOrder: ["a", "b", "c"] },
};

function record(type: string) {
  return {
    id: `q-${type}`,
    type,
    difficulty: "MEDIUM",
    cognitiveLevel: "APPLY",
    skills: [],
    purpose: "PRACTICE",
    status: "APPROVED",
    source: "MANUAL",
    text: "Question",
    explanation: "Because",
    hint: "Hint",
    tags: [],
    defaultMarks: 1,
    defaultNegativeMarks: 0,
    estimatedTimeSeconds: 60,
    content: SAMPLE_CONTENT[type],
    media: null,
    subjectId: null,
    chapterId: null,
    topicId: null,
    subtopic: null,
    createdById: "u",
    usageCount: 0,
    isArchived: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    passage: "A passage",
    passageTitle: "Read",
  };
}

describe("answer-key leak scan", () => {
  it("has a sample for every question type (keeps this test exhaustive)", () => {
    expect(Object.keys(SAMPLE_CONTENT).sort()).toEqual(Object.keys(questionContentSchemas).sort());
  });

  for (const type of Object.keys(questionContentSchemas)) {
    it(`${type}: the in-test payload carries no key, explanation or hint`, () => {
      const json = JSON.stringify(toStudentQuestionDto(record(type)));
      for (const field of KEY_FIELDS) expect(json).not.toContain(`"${field}"`);
      expect(json).not.toContain('"explanation"');
      expect(json).not.toContain('"hint"');
      // …but the passage a case-based question needs is there.
      expect(json).toContain("A passage");
    });

    it(`${type}: a result that hides answers carries no key`, () => {
      const json = JSON.stringify(toResultQuestionDto(record(type), { showCorrectAnswers: false, showSolutions: false }));
      for (const field of KEY_FIELDS) expect(json).not.toContain(`"${field}"`);
    });
  }

  it("never shows SEQUENCE items in answer order", () => {
    const out = scrambleSequenceItems(SAMPLE_CONTENT.SEQUENCE, "seed", seededShuffle) as { items: { id: string }[] };
    expect(out.items.map((i) => i.id)).not.toEqual(["a", "b", "c"]);
  });
});
