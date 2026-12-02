import { describe, expect, it } from "vitest";
import { scoreAnswer, longestCommonSubsequence, resolvePartialPolicy } from "@/lib/assessment/scoring";
import { effectiveNegativeMarks, effectiveQuestion } from "@/lib/assessment/questionView";
import { scrambleSequenceItems, toResultQuestionDto, toStudentQuestionDto } from "@/lib/assessment/dto";
import { seededShuffle } from "@/lib/assessment/shuffle";
import { questionContentHash, normalizeForHash } from "@/lib/questionbank/hash";
import { legacyToLevel, levelToLegacy, resolveDifficulty } from "@/lib/questionbank/difficulty";
import { csvRowsToQuestions, parseCsv, questionToCsvRow, toCsv, CSV_COLUMNS } from "@/lib/questionbank/csv";
import { canReviewVersion, reviewReadinessProblems } from "@/lib/questionbank/reviewRules";
import { questionContentSchemas, updateQuestionSchema } from "@/lib/validation/question";

const multi = {
  options: [{ id: "a", text: "2" }, { id: "b", text: "3" }, { id: "c", text: "4" }, { id: "d", text: "5" }],
  correctOptionIds: ["a", "b", "d"],
};
const seq = {
  items: [{ id: "a", text: "Egg" }, { id: "b", text: "Caterpillar" }, { id: "c", text: "Pupa" }, { id: "d", text: "Butterfly" }],
  correctOrder: ["a", "b", "c", "d"],
};

describe("marking schemes", () => {
  it("keeps MULTIPLE_CORRECT all-or-nothing by default", () => {
    expect(scoreAnswer("MULTIPLE_CORRECT", multi, { selectedOptionIds: ["a", "b"] }, 3, 1)).toEqual({ autoScored: true, isCorrect: false, marksObtained: -1 });
  });
  it("gives proportional MULTIPLE_CORRECT credit, with wrong picks cancelling right ones", () => {
    const scheme = { partial: "PROPORTIONAL" };
    expect(scoreAnswer("MULTIPLE_CORRECT", multi, { selectedOptionIds: ["a", "b"] }, 3, 1, scheme).marksObtained).toBe(2);
    expect(scoreAnswer("MULTIPLE_CORRECT", multi, { selectedOptionIds: ["a", "b", "c"] }, 3, 1, scheme).marksObtained).toBe(1);
    // Ticking every box when only one is right: 1 hit − 3 misses ⇒ no credit ⇒ the wrong-answer penalty.
    expect(scoreAnswer("MULTIPLE_CORRECT", { ...multi, correctOptionIds: ["a"] }, { selectedOptionIds: ["a", "b", "c", "d"] }, 3, 1, scheme).marksObtained).toBe(-1);
    expect(scoreAnswer("MULTIPLE_CORRECT", multi, { selectedOptionIds: ["a", "b", "d"] }, 3, 1, scheme)).toEqual({ autoScored: true, isCorrect: true, marksObtained: 3 });
  });
  it("keeps MATCH_FOLLOWING proportional by default and never negative when fully wrong", () => {
    const match = {
      left: [{ id: "l1", text: "Dog" }, { id: "l2", text: "Cat" }],
      right: [{ id: "r1", text: "Bark" }, { id: "r2", text: "Meow" }],
      correctPairs: [{ leftId: "l1", rightId: "r1" }, { leftId: "l2", rightId: "r2" }],
    };
    expect(resolvePartialPolicy("MATCH_FOLLOWING", null)).toBe("PROPORTIONAL");
    expect(scoreAnswer("MATCH_FOLLOWING", match, { pairs: [{ leftId: "l1", rightId: "r1" }] }, 2, 1).marksObtained).toBe(1);
    expect(scoreAnswer("MATCH_FOLLOWING", match, { pairs: [{ leftId: "l1", rightId: "r2" }] }, 2, 1).marksObtained).toBe(0);
    // Repeating a correct pair can't inflate the score.
    expect(scoreAnswer("MATCH_FOLLOWING", match, { pairs: [{ leftId: "l1", rightId: "r1" }, { leftId: "l1", rightId: "r1" }] }, 2, 0).marksObtained).toBe(1);
    expect(scoreAnswer("MATCH_FOLLOWING", match, { pairs: [{ leftId: "l1", rightId: "r1" }] }, 2, 1, { partial: "NONE" }).marksObtained).toBe(-1);
  });
  it("ignores a scheme on types without parts", () => {
    expect(resolvePartialPolicy("MCQ", { partial: "PROPORTIONAL" })).toBe("NONE");
  });
});

describe("SEQUENCE", () => {
  it("validates that correctOrder covers every item once", () => {
    expect(questionContentSchemas.SEQUENCE.safeParse(seq).success).toBe(true);
    expect(questionContentSchemas.SEQUENCE.safeParse({ ...seq, correctOrder: ["a", "a", "c", "d"] }).success).toBe(false);
  });
  it("scores exact order all-or-nothing by default", () => {
    expect(scoreAnswer("SEQUENCE", seq, { order: ["a", "b", "c", "d"] }, 2, 0).isCorrect).toBe(true);
    expect(scoreAnswer("SEQUENCE", seq, { order: ["a", "b", "d", "c"] }, 2, 0).marksObtained).toBe(0);
  });
  it("gives (LCS−1)/(n−1) partial credit, so a reversed list scores 0", () => {
    const scheme = { partial: "PROPORTIONAL" };
    expect(scoreAnswer("SEQUENCE", seq, { order: ["d", "c", "b", "a"] }, 3, 1, scheme).marksObtained).toBe(-1);
    expect(scoreAnswer("SEQUENCE", seq, { order: ["a", "b", "d", "c"] }, 3, 0, scheme).marksObtained).toBe(2);
    expect(longestCommonSubsequence(["a", "c", "b"], ["a", "b", "c"])).toBe(2);
  });
});

describe("negative marking flag (G10)", () => {
  it("zeroes per-question negatives when the test has negative marking off", () => {
    expect(effectiveNegativeMarks(1, false)).toBe(0);
    expect(effectiveNegativeMarks(1, true)).toBe(1);
  });
});

describe("version overlay", () => {
  const head = {
    id: "q1", type: "MCQ", text: "head", content: { x: 1 }, media: null, hint: null, explanation: "head-exp",
    difficulty: "EASY", difficultyLevel: 2, cognitiveLevel: "REMEMBER", skills: [], estimatedTimeSeconds: 30,
  };
  it("prefers the pinned version, keeps the head's identity", () => {
    const v = { ...head, id: "v2", text: "pinned", content: { y: 2 }, explanation: "v-exp", versionNo: 2, markingScheme: { partial: "NONE" } };
    const shown = effectiveQuestion(head, v);
    expect(shown.id).toBe("q1");
    expect(shown.text).toBe("pinned");
    expect(shown.content).toEqual({ y: 2 });
    expect(shown.versionNo).toBe(2);
  });
  it("falls back to the head for pre-versioning attempts", () => {
    expect(effectiveQuestion(head, null).text).toBe("head");
  });
});

describe("SEQUENCE never leaks its answer", () => {
  it("always scrambles items, never returning the stored order", () => {
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const out = scrambleSequenceItems({ items: seq.items.slice(0, 2) }, seed, seededShuffle) as { items: { id: string }[] };
      expect(out.items.map((i) => i.id)).not.toEqual(["a", "b"]);
    }
  });
  const record = {
    id: "q", type: "SEQUENCE", difficulty: "EASY", cognitiveLevel: "REMEMBER", skills: [], purpose: "PRACTICE", status: "APPROVED",
    source: "MANUAL", text: "Order", explanation: null, hint: null, tags: [], defaultMarks: 1, defaultNegativeMarks: 0,
    estimatedTimeSeconds: 30, content: seq, media: null, subjectId: null, chapterId: null, topicId: null, subtopic: null,
    createdById: "u", usageCount: 0, isArchived: false, createdAt: new Date(), updatedAt: new Date(),
  };
  it("strips correctOrder from student DTOs", () => {
    expect(JSON.stringify(toStudentQuestionDto(record))).not.toContain("correctOrder");
  });
  it("scrambles items on a result that hides answers", () => {
    const dto = toResultQuestionDto(record, { showCorrectAnswers: false, showSolutions: false });
    const ids = (dto.content as { items: { id: string }[] }).items.map((i) => i.id);
    expect(JSON.stringify(dto)).not.toContain("correctOrder");
    expect(ids).not.toEqual(["a", "b", "c", "d"]);
  });
});

describe("content hash", () => {
  it("collides on trivial re-typing and option order", () => {
    const a = questionContentHash({ type: "MCQ", text: "What is 2+2?", content: { options: [{ id: "a", text: "4" }, { id: "b", text: "5" }] } });
    const b = questionContentHash({ type: "MCQ", text: "  what is 2 + 2 ", content: { options: [{ id: "x", text: "5" }, { id: "y", text: "4" }] } });
    expect(a).toBe(b);
  });
  it("differs by type and by options", () => {
    const base = { text: "Pick one", content: { options: [{ id: "a", text: "1" }, { id: "b", text: "2" }] } };
    expect(questionContentHash({ type: "MCQ", ...base })).not.toBe(questionContentHash({ type: "MULTIPLE_CORRECT", ...base }));
    expect(questionContentHash({ type: "MCQ", ...base })).not.toBe(
      questionContentHash({ type: "MCQ", text: "Pick one", content: { options: [{ id: "a", text: "1" }, { id: "b", text: "3" }] } }),
    );
  });
  it("normalizes spacing around operators", () => {
    expect(normalizeForHash("3 × 4 = 12")).toBe(normalizeForHash("3×4=12"));
  });
});

describe("difficulty scale", () => {
  it("maps both ways consistently with the backfill", () => {
    expect([1, 2, 3, 4, 5].map(levelToLegacy)).toEqual(["EASY", "EASY", "MEDIUM", "HARD", "VERY_HARD"]);
    expect(legacyToLevel("MEDIUM")).toBe(3);
    expect(resolveDifficulty({ difficultyLevel: 5, difficulty: "EASY" })).toEqual({ difficultyLevel: 5, difficulty: "VERY_HARD" });
    expect(resolveDifficulty({ currentLevel: 1 })).toEqual({ difficultyLevel: 1, difficulty: "EASY" });
  });
});

describe("update schema", () => {
  it("does not inject defaults into a partial update (pre-3b bug)", () => {
    expect(updateQuestionSchema.parse({ tags: ["x"] })).toEqual({ tags: ["x"] });
  });
});

describe("CSV import", () => {
  it("parses quotes, escaped quotes, embedded commas and newlines", () => {
    expect(parseCsv('a,"b, c","say ""hi""\nthere"\r\n1,2,3\n')).toEqual([
      ["a", "b, c", 'say "hi"\nthere'],
      ["1", "2", "3"],
    ]);
  });
  it("builds every supported type and reports row errors", () => {
    const csv = toCsv([
      ["type", "text", "options", "correct", "explanation", "rubric", "partialCredit", "difficultyLevel", "cognitiveLevel"],
      ["MCQ", "3+4?", "5|6|7", "7", "e", "", "", "1", "Recall"],
      ["multiple correct", "Primes?", "2|4|5", "1|3", "e", "", "yes", "3", ""],
      ["TRUE_FALSE", "Sun is a star", "", "yes", "e", "", "", "", ""],
      ["SEQUENCE", "Order", "Egg|Larva|Pupa", "", "e", "", "", "", ""],
      ["MATCH_FOLLOWING", "Match", "Dog=Bark|Cat=Meow", "", "e", "", "", "", ""],
      ["SHORT_ANSWER", "Why?", "", "Because", "", "Reason:1|Example:1", "", "", ""],
      ["MCQ", "Bad", "a|b", "9", "", "", "", "", ""],
      ["ESSAY", "Unknown", "", "", "", "", "", "", ""],
      ["MCQ", "Bad level", "a|b", "1", "", "", "", "7", ""],
    ]);
    const { results, headerErrors } = csvRowsToQuestions(parseCsv(csv));
    expect(headerErrors).toEqual([]);
    const ok = results.filter((r) => r.ok);
    expect(ok.map((r) => (r.ok ? r.question.type : null))).toEqual(["MCQ", "MULTIPLE_CORRECT", "TRUE_FALSE", "SEQUENCE", "MATCH_FOLLOWING", "SHORT_ANSWER"]);
    const mcq = ok[0].ok ? ok[0].question : null;
    expect(mcq?.content).toEqual({ options: [{ id: "a", text: "5" }, { id: "b", text: "6" }, { id: "c", text: "7" }], correctOptionIds: ["c"] });
    expect(mcq?.cognitiveLevel).toBe("REMEMBER");
    expect(ok[1].ok && ok[1].question.markingScheme).toEqual({ partial: "PROPORTIONAL" });
    expect(ok[5].ok && ok[5].question.rubric).toEqual({ criteria: [{ id: "c1", description: "Reason", maxMarks: 1, keyPoints: [] }, { id: "c2", description: "Example", maxMarks: 1, keyPoints: [] }] });
    expect(results.filter((r) => !r.ok).map((r) => r.row)).toEqual([8, 9, 10]);
  });
  it("rejects files without the required columns", () => {
    expect(csvRowsToQuestions([["question"], ["x"]]).headerErrors[0]).toMatch(/type, text/);
  });
  it("round-trips through export", () => {
    const original = {
      type: "SEQUENCE", text: "Order", content: seq, explanation: "e", hint: null, difficultyLevel: 2, cognitiveLevel: "UNDERSTAND",
      defaultMarks: 2, defaultNegativeMarks: 0, estimatedTimeSeconds: 45, tags: ["bio"], markingScheme: { partial: "PROPORTIONAL" },
    };
    const csv = toCsv([[...CSV_COLUMNS], questionToCsvRow(original)]);
    const [row] = csvRowsToQuestions(parseCsv(csv)).results;
    expect(row.ok).toBe(true);
    if (row.ok) {
      expect(row.question.content).toEqual(seq);
      expect(row.question.tags).toEqual(["bio"]);
      expect(row.question.markingScheme).toEqual({ partial: "PROPORTIONAL" });
    }
  });
});

describe("review rules", () => {
  const base = { type: "MCQ", topicId: "t", topicInSyllabus: true, rubric: null, explanation: "because" };
  it("passes a complete objective question", () => expect(reviewReadinessProblems(base)).toEqual([]));
  it("requires a syllabus topic and an explanation", () => {
    expect(reviewReadinessProblems({ ...base, topicId: null })).toHaveLength(1);
    expect(reviewReadinessProblems({ ...base, topicInSyllabus: false })[0]).toMatch(/board syllabus/);
    expect(reviewReadinessProblems({ ...base, explanation: " " })[0]).toMatch(/explanation/);
  });
  it("requires a rubric that adds up for written answers", () => {
    const rubric = { criteria: [{ id: "c1", description: "x", maxMarks: 1, keyPoints: [] }] };
    expect(reviewReadinessProblems({ ...base, type: "LONG_ANSWER", explanation: null })[0]).toMatch(/rubric/);
    expect(reviewReadinessProblems({ ...base, type: "LONG_ANSWER", rubric, defaultMarks: 1 })).toEqual([]);
    expect(reviewReadinessProblems({ ...base, type: "LONG_ANSWER", rubric, defaultMarks: 3 })[0]).toMatch(/adds up to 1/);
  });
  it("never lets an author review their own question", () => {
    expect(canReviewVersion("u1", ["u1", "u2"])).toBe(false);
    expect(canReviewVersion("u3", ["u1", "u2"])).toBe(true);
  });
});
