import { z } from "zod";
import { MAX_CLASS_LEVEL, MIN_CLASS_LEVEL } from "@/lib/curriculum/stage";

/**
 * Bulk syllabus format (import + export). Pure and client-safe, so the admin
 * page can preview a file before sending it.
 *
 * JSON (canonical):
 * {
 *   "board": "CBSE", "academicYear": "2026-27", "source": "NCERT 2025-26",
 *   "syllabi": [{
 *     "classLevel": 6, "subject": "mathematics", "title": "…", "notes": "…",
 *     "chapters": [{ "name": "Patterns in Mathematics",
 *       "topics": ["Number patterns", { "name": "Shapes", "conceptKey": "math.patterns.shapes",
 *                  "subtopics": ["Triangular numbers"], "objectives": ["Identify …"] }] }]
 *   }]
 * }
 *
 * CSV (one row per leaf; repeated cells are fine, order is kept):
 *   board,class,subject,academicYear,chapter,topic,subtopic,objective,conceptKey
 */

const name = z.string().trim().min(1).max(160);
const objective = z.string().trim().min(3).max(500);

const subtopicSchema = z.union([name, z.object({ name, objectives: z.array(objective).max(20).optional() })]);
const topicSchema = z.union([
  name,
  z.object({
    name,
    conceptKey: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/).max(120).optional(),
    subtopics: z.array(subtopicSchema).max(40).optional(),
    objectives: z.array(objective).max(20).optional(),
  }),
]);
const chapterSchema = z.object({ name, topics: z.array(topicSchema).max(80).default([]) });
const syllabusDocSchema = z.object({
  classLevel: z.coerce.number().int().min(MIN_CLASS_LEVEL).max(MAX_CLASS_LEVEL),
  subject: z.string().trim().min(1).max(80),
  title: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
  chapters: z.array(chapterSchema).min(1, "A syllabus needs at least one chapter").max(60),
});
export const syllabusFileSchema = z.object({
  board: z.string().trim().min(2).max(24),
  academicYear: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use the form "2026-27"'),
  source: z.string().trim().max(300).optional(),
  syllabi: z.array(syllabusDocSchema).min(1).max(200),
});
export type SyllabusFile = z.infer<typeof syllabusFileSchema>;

/** Normalized tree ready to write: names unique within a chapter (Topic has @@unique(chapterId, name)). */
export type NormalizedTopic = { name: string; conceptKey: string | null; objectives: string[]; subtopics: { name: string; objectives: string[] }[] };
export type NormalizedSyllabus = {
  classLevel: number;
  subject: string;
  title: string | null;
  notes: string | null;
  chapters: { name: string; topics: NormalizedTopic[] }[];
};

export function normalizeSyllabus(doc: z.infer<typeof syllabusDocSchema>): { syllabus: NormalizedSyllabus; warnings: string[] } {
  const warnings: string[] = [];
  const chapters: NormalizedSyllabus["chapters"] = [];
  const seenChapters = new Set<string>();
  for (const c of doc.chapters) {
    const key = c.name.toLowerCase();
    if (seenChapters.has(key)) {
      warnings.push(`Class ${doc.classLevel} ${doc.subject}: duplicate chapter “${c.name}” merged.`);
      continue;
    }
    seenChapters.add(key);
    const usedNames = new Set<string>();
    const topics: NormalizedTopic[] = [];
    const claim = (wanted: string, parent?: string) => {
      let n = wanted;
      if (usedNames.has(n.toLowerCase())) n = parent ? `${wanted} (${parent})` : `${wanted} (2)`;
      let i = 3;
      while (usedNames.has(n.toLowerCase())) n = `${wanted} (${i++})`;
      if (n !== wanted) warnings.push(`“${c.name}”: renamed duplicate “${wanted}” to “${n}”.`);
      usedNames.add(n.toLowerCase());
      return n;
    };
    for (const t of c.topics) {
      const raw = typeof t === "string" ? { name: t } : t;
      const topicName = claim(raw.name);
      topics.push({
        name: topicName,
        conceptKey: "conceptKey" in raw ? (raw.conceptKey ?? null) : null,
        objectives: "objectives" in raw ? [...new Set(raw.objectives ?? [])] : [],
        subtopics: ("subtopics" in raw ? (raw.subtopics ?? []) : []).map((s) => {
          const sub = typeof s === "string" ? { name: s, objectives: [] as string[] } : { name: s.name, objectives: s.objectives ?? [] };
          return { name: claim(sub.name, topicName), objectives: [...new Set(sub.objectives)] };
        }),
      });
    }
    chapters.push({ name: c.name, topics });
  }
  return {
    syllabus: { classLevel: doc.classLevel, subject: doc.subject, title: doc.title ?? null, notes: doc.notes ?? null, chapters },
    warnings,
  };
}

// --- CSV --------------------------------------------------------------------------

export const SYLLABUS_CSV_COLUMNS = ["board", "class", "subject", "academicYear", "chapter", "topic", "subtopic", "objective", "conceptKey"] as const;

/** Groups flat CSV rows (already parsed into string[][]) into syllabus files, one per board+year. */
export function syllabusCsvToFiles(rows: string[][]): { files: SyllabusFile[]; errors: string[] } {
  if (!rows.length) return { files: [], errors: ["The file is empty."] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (n: string) => header.indexOf(n.toLowerCase());
  const missing = ["board", "class", "subject", "academicyear", "chapter"].filter((c) => col(c) < 0);
  if (missing.length) return { files: [], errors: [`Missing column(s): ${missing.join(", ")}`] };

  const errors: string[] = [];
  type Draft = { classLevel: number; subject: string; chapters: Map<string, Map<string, { conceptKey?: string; objectives: string[]; subtopics: Map<string, string[]> }>> };
  const byFile = new Map<string, { board: string; academicYear: string; syllabi: Map<string, Draft> }>();

  rows.slice(1).forEach((r, i) => {
    const get = (n: string) => (col(n) >= 0 ? (r[col(n)] ?? "").trim() : "");
    const board = get("board").toUpperCase();
    const academicYear = get("academicYear");
    const classLevel = Number(get("class").replace(/^class\s*/i, ""));
    const subject = get("subject");
    const chapter = get("chapter");
    if (!board || !academicYear || !subject || !chapter || !Number.isInteger(classLevel)) {
      errors.push(`Row ${i + 2}: board, class, subject, academicYear and chapter are required.`);
      return;
    }
    const fileKey = `${board}|${academicYear}`;
    const file = byFile.get(fileKey) ?? { board, academicYear, syllabi: new Map() };
    byFile.set(fileKey, file);
    const sKey = `${classLevel}|${subject.toLowerCase()}`;
    const draft = file.syllabi.get(sKey) ?? { classLevel, subject, chapters: new Map() };
    file.syllabi.set(sKey, draft);
    const topics = draft.chapters.get(chapter) ?? new Map();
    draft.chapters.set(chapter, topics);
    const topic = get("topic");
    if (!topic) return;
    const t = topics.get(topic) ?? { objectives: [], subtopics: new Map() };
    topics.set(topic, t);
    if (get("conceptKey")) t.conceptKey = get("conceptKey");
    const sub = get("subtopic");
    const obj = get("objective");
    if (sub) {
      const subObjectives = t.subtopics.get(sub) ?? [];
      t.subtopics.set(sub, subObjectives);
      if (obj) subObjectives.push(obj);
    } else if (obj) {
      t.objectives.push(obj);
    }
  });

  const files: SyllabusFile[] = [...byFile.values()].map((f) => ({
    board: f.board,
    academicYear: f.academicYear,
    syllabi: [...f.syllabi.values()].map((d) => ({
      classLevel: d.classLevel,
      subject: d.subject,
      chapters: [...d.chapters.entries()].map(([chapterName, topics]) => ({
        name: chapterName,
        topics: [...topics.entries()].map(([topicName, t]) => ({
          name: topicName,
          ...(t.conceptKey ? { conceptKey: t.conceptKey } : {}),
          ...(t.objectives.length ? { objectives: t.objectives } : {}),
          ...(t.subtopics.size ? { subtopics: [...t.subtopics.entries()].map(([n, o]) => (o.length ? { name: n, objectives: o } : n)) } : {}),
        })),
      })),
    })),
  }));
  return { files, errors };
}

/** Flattens a tree to CSV rows (inverse of syllabusCsvToFiles). */
export function syllabusToCsvRows(board: string, academicYear: string, s: NormalizedSyllabus): string[][] {
  const rows: string[][] = [];
  for (const c of s.chapters) {
    if (!c.topics.length) rows.push([board, String(s.classLevel), s.subject, academicYear, c.name, "", "", "", ""]);
    for (const t of c.topics) {
      const base = [board, String(s.classLevel), s.subject, academicYear, c.name, t.name];
      if (!t.subtopics.length && !t.objectives.length) rows.push([...base, "", "", t.conceptKey ?? ""]);
      for (const o of t.objectives) rows.push([...base, "", o, t.conceptKey ?? ""]);
      for (const sub of t.subtopics) {
        if (!sub.objectives.length) rows.push([...base, sub.name, "", t.conceptKey ?? ""]);
        for (const o of sub.objectives) rows.push([...base, sub.name, o, t.conceptKey ?? ""]);
      }
    }
  }
  return rows;
}

/** Subject aliases accepted in files (lower-case) → canonical slug. */
export const SUBJECT_ALIASES: Record<string, string> = {
  maths: "mathematics",
  math: "mathematics",
  mathematics: "mathematics",
  science: "science",
  sst: "social-science",
  "social science": "social-science",
  "social studies": "social-science",
  evs: "evs",
  "environmental studies": "evs",
  "the world around us": "evs",
  english: "english",
  hindi: "hindi",
  physics: "physics",
  chemistry: "chemistry",
  biology: "biology",
  "computer science": "computer-science",
  economics: "economics",
  accountancy: "accountancy",
  "business studies": "business-studies",
};

/** Subjects the importer may create if the bank doesn't have them yet (DB-only; no marketing pages). */
export const CREATABLE_SUBJECTS: Record<string, { name: string; shortDescription: string; icon: string }> = {
  science: { name: "Science", shortDescription: "Physics, chemistry and biology for Classes 6–10.", icon: "atom" },
  hindi: { name: "Hindi", shortDescription: "Hindi language and literature.", icon: "book-open" },
  evs: { name: "EVS", shortDescription: "Environmental Studies / The World Around Us (Classes 3–5).", icon: "globe-2" },
  economics: { name: "Economics", shortDescription: "Economics for Classes 11–12.", icon: "globe-2" },
  accountancy: { name: "Accountancy", shortDescription: "Accountancy for Classes 11–12.", icon: "sigma" },
  "business-studies": { name: "Business Studies", shortDescription: "Business Studies for Classes 11–12.", icon: "globe-2" },
};

export function canonicalSubjectSlug(input: string): string {
  const k = input.trim().toLowerCase();
  return SUBJECT_ALIASES[k] ?? k.replace(/\s+/g, "-");
}
