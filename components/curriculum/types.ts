/** Client-side shapes of the curriculum API responses (lib/curriculum/*). */

export type Board = { id: string; code: string; name: string; kind: string; isActive: boolean; order: number };
export type AcademicYear = { id: string; label: string; startsOn: string; endsOn: string; isCurrent: boolean };
export type SubjectOption = { id: string; name: string; slug: string; icon?: string };

export type CatalogResponse = { boards: Board[]; academicYears: AcademicYear[]; subjects: SubjectOption[] };

export type SyllabusStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export type SyllabusHeader = {
  id: string;
  classLevel: number;
  version: number;
  status: SyllabusStatus;
  title: string | null;
  notes: string | null;
  publishedAt: string | null;
  board: { id: string; code: string; name: string };
  subject: { id: string; name: string };
  academicYear: { id: string; label: string; isCurrent?: boolean };
  label: string;
};

export type SyllabusRow = SyllabusHeader & { chapterCount: number; updatedAt: string };

export type TopicNode = {
  id: string;
  name: string;
  order: number;
  parentTopicId: string | null;
  conceptKey: string | null;
  questionCount: number;
  objectives: { id: string; code: string; statement: string; cognitiveLevel: string | null }[];
  misconceptions?: { id: string; code: string; description: string }[];
  prerequisites: { id: string; name: string; chapterName: string; syllabusLabel: string | null }[];
  subtopics?: TopicNode[];
};

export type ChapterNode = { id: string; name: string; order: number; questionCount: number; topics: TopicNode[] };

export type SyllabusTree = {
  syllabus: SyllabusHeader;
  chapters: ChapterNode[];
  adoptableChapters?: { id: string; name: string; _count: { topics: number; questions: number } }[];
};

export const SYLLABUS_STATUS_LABEL: Record<SyllabusStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Published",
  ARCHIVED: "Archived",
};

export const SYLLABUS_STATUS_TONE: Record<SyllabusStatus, "lime" | "ink" | "outline"> = {
  DRAFT: "outline",
  ACTIVE: "lime",
  ARCHIVED: "ink",
};

export const COGNITIVE_LABEL: Record<string, string> = {
  REMEMBER: "Recall",
  UNDERSTAND: "Understanding",
  APPLY: "Application",
  ANALYZE: "Analysis",
  EVALUATE: "HOTS",
  CREATE: "HOTS",
};
