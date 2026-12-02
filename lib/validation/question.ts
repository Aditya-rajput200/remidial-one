import { z } from "zod";

/**
 * Per-QuestionType schemas for the two JSON payloads that vary by type:
 * `Question.content` (the question definition — options/correct answers/
 * tolerance/pairs) and a `StudentAnswer.response` (what a student actually
 * submitted). Both manual question creation and AI-generated drafts are
 * validated through the exact same `questionContentSchemas` map — this is
 * the spec's §38 "never trust AI output blindly" safety gate.
 *
 * Answer keys (correctOptionIds, correctAnswer, acceptedAnswers,
 * correctPairs, correctValue, correctExpression) live only in `content` and
 * must never reach a student-facing DTO — see lib/assessment/dto.ts.
 */

const optionSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1).max(2000),
  // Picture options (Phase 3b) — the Class 3–5 "picture choice" format is an
  // MCQ whose options carry images, not a separate type.
  imageUrl: z.url().max(2000).optional(),
});

const mcqContentSchema = z.object({
  options: z.array(optionSchema).min(2).max(10),
  correctOptionIds: z.array(z.string().min(1)).length(1),
});

const multipleCorrectContentSchema = z.object({
  options: z.array(optionSchema).min(2).max(10),
  correctOptionIds: z.array(z.string().min(1)).min(1),
});

const trueFalseContentSchema = z.object({
  correctAnswer: z.boolean(),
});

const fillBlankContentSchema = z.object({
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).min(1),
  caseSensitive: z.boolean().default(false),
});

const matchPairSchema = z.object({ leftId: z.string().min(1), rightId: z.string().min(1) });

const matchFollowingContentSchema = z.object({
  left: z.array(optionSchema).min(2).max(10),
  right: z.array(optionSchema).min(2).max(10),
  correctPairs: z.array(matchPairSchema).min(2),
});

const shortAnswerContentSchema = z.object({
  expectedAnswer: z.string().trim().max(2000).optional(),
  rubric: z.string().trim().max(2000).optional(),
  maxWords: z.number().int().min(1).max(200).optional(),
});

const longAnswerContentSchema = z.object({
  expectedAnswer: z.string().trim().max(5000).optional(),
  rubric: z.string().trim().max(2000).optional(),
  maxWords: z.number().int().min(1).max(2000).optional(),
});

const imageAnswerContentSchema = z.object({
  instructions: z.string().trim().max(1000).optional(),
  rubric: z.string().trim().max(2000).optional(),
});

const numericalContentSchema = z.object({
  correctValue: z.number(),
  tolerance: z.number().min(0).default(0),
  unit: z.string().trim().max(50).optional(),
});

const equationContentSchema = z.object({
  correctExpression: z.string().trim().min(1).max(500),
  tolerance: z.number().min(0).default(0),
});

const sequenceContentSchema = z
  .object({
    items: z.array(optionSchema).min(2).max(10),
    correctOrder: z.array(z.string().min(1)).min(2).max(10),
  })
  .refine(
    (c) => c.correctOrder.length === c.items.length && new Set(c.correctOrder).size === c.items.length && c.correctOrder.every((id) => c.items.some((i) => i.id === id)),
    { message: "correctOrder must list every item id exactly once", path: ["correctOrder"] },
  );

export const questionContentSchemas = {
  MCQ: mcqContentSchema,
  MULTIPLE_CORRECT: multipleCorrectContentSchema,
  TRUE_FALSE: trueFalseContentSchema,
  FILL_BLANK: fillBlankContentSchema,
  MATCH_FOLLOWING: matchFollowingContentSchema,
  SHORT_ANSWER: shortAnswerContentSchema,
  LONG_ANSWER: longAnswerContentSchema,
  IMAGE_ANSWER: imageAnswerContentSchema,
  NUMERICAL: numericalContentSchema,
  EQUATION: equationContentSchema,
  SEQUENCE: sequenceContentSchema,
} as const;

export type QuestionTypeKey = keyof typeof questionContentSchemas;

export function parseQuestionContent(type: QuestionTypeKey, content: unknown) {
  return questionContentSchemas[type].parse(content);
}

// --- Student response payloads ---------------------------------------------

const mcqResponseSchema = z.object({ selectedOptionId: z.string().min(1) });
const multipleCorrectResponseSchema = z.object({ selectedOptionIds: z.array(z.string().min(1)) });
const trueFalseResponseSchema = z.object({ value: z.boolean() });
const fillBlankResponseSchema = z.object({ text: z.string().trim().max(500) });
const matchFollowingResponseSchema = z.object({ pairs: z.array(matchPairSchema) });
const textResponseSchema = z.object({ text: z.string().trim().max(20000) });
const imageAnswerResponseSchema = z.object({ note: z.string().trim().max(1000).optional() });
const numericalResponseSchema = z.object({ value: z.number() });
const equationResponseSchema = z.object({ text: z.string().trim().max(1000) });
const sequenceResponseSchema = z.object({ order: z.array(z.string().min(1)).max(10) });

export const answerResponseSchemas = {
  MCQ: mcqResponseSchema,
  MULTIPLE_CORRECT: multipleCorrectResponseSchema,
  TRUE_FALSE: trueFalseResponseSchema,
  FILL_BLANK: fillBlankResponseSchema,
  MATCH_FOLLOWING: matchFollowingResponseSchema,
  SHORT_ANSWER: textResponseSchema,
  LONG_ANSWER: textResponseSchema,
  IMAGE_ANSWER: imageAnswerResponseSchema,
  NUMERICAL: numericalResponseSchema,
  EQUATION: equationResponseSchema,
  SEQUENCE: sequenceResponseSchema,
} as const;

export function parseAnswerResponse(type: QuestionTypeKey, response: unknown) {
  return answerResponseSchemas[type].parse(response);
}

// --- Marking scheme & rubric (Phase 3b) -------------------------------------

/**
 * Per-version scoring policy. `partial` applies only to types with
 * independent parts (MULTIPLE_CORRECT, MATCH_FOLLOWING, SEQUENCE); others are
 * always all-or-nothing. When omitted, MATCH_FOLLOWING defaults to
 * PROPORTIONAL (its pre-3b behaviour) and everything else to NONE.
 */
export const markingSchemeSchema = z.object({
  partial: z.enum(["NONE", "PROPORTIONAL"]),
});
export type MarkingScheme = z.infer<typeof markingSchemeSchema>;

export const rubricSchema = z
  .object({
    criteria: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          description: z.string().trim().min(1).max(500),
          maxMarks: z.number().min(0).max(100),
          keyPoints: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
        }),
      )
      .min(1)
      .max(20),
  })
  .refine((r) => new Set(r.criteria.map((c) => c.id)).size === r.criteria.length, { message: "Criterion ids must be unique" });
export type Rubric = z.infer<typeof rubricSchema>;

export const sourceRefSchema = z.object({
  exam: z.string().trim().max(60).optional(),
  year: z.number().int().min(1990).max(2100).optional(),
  paper: z.string().trim().max(120).optional(),
  qNo: z.string().trim().max(20).optional(),
});

// --- Question CRUD -----------------------------------------------------------

const QUESTION_TYPES = Object.keys(questionContentSchemas) as [QuestionTypeKey, ...QuestionTypeKey[]];
const DIFFICULTIES = ["EASY", "MEDIUM", "HARD", "VERY_HARD"] as const;
const COGNITIVE_LEVELS = ["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"] as const;
const QUESTION_SKILLS = [
  "MEMORY",
  "RECALL",
  "CONCEPTUAL_UNDERSTANDING",
  "READING",
  "WRITING",
  "MENTAL_ABILITY",
  "LOGICAL_REASONING",
  "CRITICAL_THINKING",
  "PROBLEM_SOLVING",
  "ANALYTICAL_THINKING",
  "APPLICATION",
  "CALCULATION",
  "INTERPRETATION",
  "CREATIVITY",
  "COMMUNICATION",
] as const;
const QUESTION_PURPOSES = ["DIAGNOSTIC", "PRACTICE", "REVISION", "ASSESSMENT", "COMPETITIVE", "REMEDIAL", "MASTERY"] as const;

// Plain (refinement-free) base shape shared by create/update — kept separate
// from the `.superRefine()`-attached schemas below so `.partial()` never
// carries create's "type is required" refinement onto the update schema
// (Zod v4 attaches checks to the object itself rather than wrapping it, so
// deriving update from create's refined schema would re-run create's check
// with a possibly-undefined `type`).
const questionFieldsSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  subjectId: z.string().min(1).optional(),
  chapterId: z.string().min(1).optional(),
  topicId: z.string().min(1).optional(),
  subtopic: z.string().trim().max(200).optional(),
  difficulty: z.enum(DIFFICULTIES).default("MEDIUM"),
  cognitiveLevel: z.enum(COGNITIVE_LEVELS).default("UNDERSTAND"),
  skills: z.array(z.enum(QUESTION_SKILLS)).default([]),
  purpose: z.enum(QUESTION_PURPOSES).default("ASSESSMENT"),
  text: z.string().trim().min(1).max(5000),
  explanation: z.string().trim().max(5000).optional(),
  hint: z.string().trim().max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).default([]),
  defaultMarks: z.number().min(0).max(1000).default(1),
  defaultNegativeMarks: z.number().min(0).max(1000).default(0),
  estimatedTimeSeconds: z.number().int().min(5).max(3600).default(60),
  content: z.unknown(),
  media: z.unknown().optional(),
  // Phase 3b. difficultyLevel (1–5) wins over the legacy `difficulty` enum
  // when given; the two are kept in sync by lib/questionbank/versioning.ts.
  difficultyLevel: z.number().int().min(1).max(5).optional(),
  workedSolution: z.string().trim().max(10000).optional().nullable(),
  markingScheme: markingSchemeSchema.optional().nullable(),
  rubric: rubricSchema.optional().nullable(),
  objectiveIds: z.array(z.string().min(1)).max(10).optional(),
  isPYQ: z.boolean().optional(),
  sourceRef: sourceRefSchema.optional().nullable(),
  // Phase 5: case-/passage-based questions. Sibling questions share the
  // same passage text; the player shows it above the question.
  passageTitle: z.string().trim().max(200).optional().nullable(),
  passage: z.string().trim().max(10000).optional().nullable(),
});

export const createQuestionSchema = questionFieldsSchema.superRefine((data, ctx) => {
  const result = questionContentSchemas[data.type].safeParse(data.content);
  if (!result.success) {
    for (const issue of result.error.issues) {
      ctx.addIssue({ ...issue, path: ["content", ...issue.path] });
    }
  }
});

// Same fields WITHOUT defaults: `.partial()` keeps `.default()`s in Zod v4,
// so deriving update from the create shape used to inject difficulty=MEDIUM,
// skills=[], marks=1… into every PATCH and silently reset them (fixed 3b).
const updatableFieldsSchema = questionFieldsSchema.extend({
  difficulty: z.enum(DIFFICULTIES),
  cognitiveLevel: z.enum(COGNITIVE_LEVELS),
  skills: z.array(z.enum(QUESTION_SKILLS)),
  purpose: z.enum(QUESTION_PURPOSES),
  tags: z.array(z.string().trim().min(1).max(50)),
  defaultMarks: z.number().min(0).max(1000),
  defaultNegativeMarks: z.number().min(0).max(1000),
  estimatedTimeSeconds: z.number().int().min(5).max(3600),
});

export const updateQuestionSchema = updatableFieldsSchema
  .partial()
  .extend({
    isArchived: z.boolean().optional(),
    status: z.enum(["DRAFT", "APPROVED", "ARCHIVED"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.type || data.content === undefined) return;
    const result = questionContentSchemas[data.type].safeParse(data.content);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({ ...issue, path: ["content", ...issue.path] });
      }
    }
  });

export const questionSearchSchema = z.object({
  q: z.string().trim().max(200).optional(),
  subjectId: z.string().optional(),
  chapterId: z.string().optional(),
  topicId: z.string().optional(),
  type: z.enum(QUESTION_TYPES).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  skill: z.enum(QUESTION_SKILLS).optional(),
  cognitiveLevel: z.enum(COGNITIVE_LEVELS).optional(),
  status: z.enum(["DRAFT", "APPROVED", "ARCHIVED"]).optional(),
  reviewStatus: z.enum(["DRAFT", "PENDING_REVIEW", "NEEDS_CHANGES", "APPROVED"]).optional(),
  difficultyLevel: z.coerce.number().int().min(1).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createChapterSchema = z.object({ name: z.string().trim().min(1).max(200) });
export const createTopicSchema = z.object({ name: z.string().trim().min(1).max(200) });
