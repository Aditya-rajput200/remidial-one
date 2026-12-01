import { z } from "zod";
import {
  EXAM_TRACK_VALUES,
  LANGUAGE_VALUES,
  MAX_CLASS_LEVEL,
  MIN_CLASS_LEVEL,
  STREAM_VALUES,
} from "@/lib/curriculum/stage";

const id = z.string().trim().min(1).max(64);
const name = z.string().trim().min(1, "Required").max(160);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const classLevelSchema = z.coerce
  .number()
  .int()
  .min(MIN_CLASS_LEVEL, `Class must be ${MIN_CLASS_LEVEL}–${MAX_CLASS_LEVEL}`)
  .max(MAX_CLASS_LEVEL, `Class must be ${MIN_CLASS_LEVEL}–${MAX_CLASS_LEVEL}`);

/** Lowercase dotted slug, e.g. "math.fractions.equivalent". */
export const conceptKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, "Use lowercase letters, digits, dots, dashes (e.g. math.fractions.equivalent)")
  .max(120);

const cognitiveLevel = z.enum(["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"]);

// --- Boards & years ---------------------------------------------------------

export const boardCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,24}$/, "2–24 letters/digits, e.g. CBSE or MH-SSC"),
  name,
  kind: z.enum(["CENTRAL", "STATE", "INTERNATIONAL", "OTHER"]).default("OTHER"),
});

export const boardUpdateSchema = z.object({
  name: name.optional(),
  kind: z.enum(["CENTRAL", "STATE", "INTERNATIONAL", "OTHER"]).optional(),
  isActive: z.boolean().optional(),
  order: z.number().int().min(0).max(10_000).optional(),
});

const isoDate = z.iso.date("Use YYYY-MM-DD");

export const academicYearCreateSchema = z
  .object({
    label: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use the form "2026-27"'),
    startsOn: isoDate,
    endsOn: isoDate,
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.endsOn > v.startsOn, { message: "End date must be after the start date", path: ["endsOn"] });

export const academicYearUpdateSchema = z.object({
  isCurrent: z.literal(true),
});

// --- Syllabus ---------------------------------------------------------------

export const syllabusCreateSchema = z.object({
  boardId: id,
  classLevel: classLevelSchema,
  subjectId: id,
  academicYearId: id,
  title: optionalText(160),
  notes: optionalText(2000),
});

export const syllabusUpdateSchema = z.object({
  title: optionalText(160),
  notes: optionalText(2000),
});

export const syllabusCloneSchema = z.object({
  /** Clone into another academic year (version 1 there), or omit for a new version of the same year. */
  academicYearId: id.optional(),
});

export const syllabusListQuerySchema = z.object({
  boardId: id.optional(),
  classLevel: classLevelSchema.optional(),
  subjectId: id.optional(),
  academicYearId: id.optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
});

/** Every edit to a syllabus tree goes through one discriminated op, checked against the syllabus's status in one place. */
export const syllabusOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("addChapter"), name }),
  z.object({ op: z.literal("updateChapter"), chapterId: id, name }),
  z.object({ op: z.literal("deleteChapter"), chapterId: id }),
  z.object({ op: z.literal("moveChapter"), chapterId: id, direction: z.enum(["up", "down"]) }),
  z.object({ op: z.literal("adoptLegacyChapters"), chapterIds: z.array(id).min(1).max(100) }),

  z.object({
    op: z.literal("addTopic"),
    chapterId: id,
    name,
    parentTopicId: id.optional().nullable(),
    conceptKey: conceptKeySchema.optional().nullable(),
  }),
  z.object({
    op: z.literal("updateTopic"),
    topicId: id,
    name: name.optional(),
    conceptKey: conceptKeySchema.nullable().optional().or(z.literal("").transform(() => null)),
  }),
  z.object({ op: z.literal("deleteTopic"), topicId: id }),
  z.object({ op: z.literal("moveTopic"), topicId: id, direction: z.enum(["up", "down"]) }),

  z.object({
    op: z.literal("addObjective"),
    topicId: id,
    code: z.string().trim().max(24).optional(),
    statement: z.string().trim().min(3, "Describe the objective").max(500),
    cognitiveLevel: cognitiveLevel.optional().nullable(),
  }),
  z.object({
    op: z.literal("updateObjective"),
    objectiveId: id,
    statement: z.string().trim().min(3).max(500).optional(),
    cognitiveLevel: cognitiveLevel.optional().nullable(),
  }),
  z.object({ op: z.literal("deleteObjective"), objectiveId: id }),

  z.object({
    op: z.literal("addMisconception"),
    topicId: id,
    code: z.string().trim().max(24).optional(),
    description: z.string().trim().min(3, "Describe the misconception").max(500),
  }),
  z.object({ op: z.literal("deleteMisconception"), misconceptionId: id }),

  z.object({ op: z.literal("addPrerequisite"), topicId: id, prerequisiteTopicId: id }),
  z.object({ op: z.literal("removePrerequisite"), topicId: id, prerequisiteTopicId: id }),
]);
export type SyllabusOp = z.infer<typeof syllabusOpSchema>;
export type SyllabusOpName = SyllabusOp["op"];

export const topicSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
  excludeSyllabusId: id.optional(),
  boardId: id.optional(),
  subjectId: id.optional(),
});

// --- Student academic profile -------------------------------------------------

export const academicProfileSchema = z
  .object({
    boardId: id,
    classLevel: classLevelSchema,
    academicYearId: id,
    subjectIds: z.array(id).min(1, "Pick at least one subject").max(15),
    stream: z.enum(STREAM_VALUES).optional().nullable(),
    preferredLanguage: z.enum(LANGUAGE_VALUES).default("en"),
    learningGoals: optionalText(500),
    upcomingExam: optionalText(200),
    difficultTopics: optionalText(500),
    examTracks: z.array(z.enum(EXAM_TRACK_VALUES)).max(5).default([]),
  })
  .transform((v) => ({
    ...v,
    subjectIds: [...new Set(v.subjectIds)],
    // Streams only mean something in 11–12, competitive tracks only from 9.
    stream: v.classLevel >= 11 ? (v.stream ?? null) : null,
    examTracks: v.classLevel >= 9 ? [...new Set(v.examTracks)] : [],
  }));
export type AcademicProfileInput = z.infer<typeof academicProfileSchema>;
