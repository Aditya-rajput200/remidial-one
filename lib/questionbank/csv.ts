import { z } from "zod";
import { questionContentSchemas, rubricSchema, type QuestionTypeKey } from "@/lib/validation/question";

/**
 * Bulk import/export format for the question bank (§B4). Pure and
 * client-safe, so the import page can preview row errors before sending.
 *
 * One row per question. Columns (header names are case-insensitive):
 *   type, text, options, correct, explanation, hint, difficultyLevel,
 *   cognitiveLevel, marks, negativeMarks, timeSeconds, tags, tolerance, unit,
 *   rubric, partialCredit, isPYQ, sourceExam, sourceYear
 * List cells use "|" as the separator. Per type:
 *   MCQ               options "A|B|C|D", correct = 1-based index ("2") or the option text
 *   MULTIPLE_CORRECT  options as above, correct "1|3"
 *   TRUE_FALSE        correct "true" / "false"
 *   FILL_BLANK        correct "answer|alternative"
 *   NUMERICAL         correct "3.5", optional tolerance + unit
 *   EQUATION          correct "3/4", optional tolerance
 *   MATCH_FOLLOWING   options "left=right|left=right" (the pairs as written are the key)
 *   SEQUENCE          options = items in the CORRECT order (students get them shuffled)
 *   SHORT_ANSWER / LONG_ANSWER  correct = model answer (optional); rubric "criterion:marks|criterion:marks"
 *   IMAGE_ANSWER      correct = instructions (optional); rubric as above
 */

export const CSV_COLUMNS = [
  "type",
  "text",
  "options",
  "correct",
  "explanation",
  "hint",
  "difficultyLevel",
  "cognitiveLevel",
  "marks",
  "negativeMarks",
  "timeSeconds",
  "tags",
  "tolerance",
  "unit",
  "rubric",
  "partialCredit",
  "isPYQ",
  "sourceExam",
  "sourceYear",
] as const;

export const MAX_IMPORT_ROWS = 500;

/** RFC 4180 CSV: quoted fields, "" escapes, CRLF/LF, commas/newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const input = text.replace(/^﻿/, "");

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function escapeCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map(escapeCell).join(",")).join("\r\n") + "\r\n";
}

const list = (cell: string | undefined) =>
  (cell ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

const COGNITIVE = ["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"] as const;
const COGNITIVE_ALIASES: Record<string, (typeof COGNITIVE)[number]> = {
  RECALL: "REMEMBER",
  UNDERSTANDING: "UNDERSTAND",
  APPLICATION: "APPLY",
  ANALYSIS: "ANALYZE",
  HOTS: "EVALUATE",
};

export type ImportedQuestion = {
  type: QuestionTypeKey;
  text: string;
  content: unknown;
  explanation?: string;
  hint?: string;
  difficultyLevel: number;
  cognitiveLevel: (typeof COGNITIVE)[number];
  defaultMarks: number;
  defaultNegativeMarks: number;
  estimatedTimeSeconds: number;
  tags: string[];
  rubric: unknown;
  markingScheme: { partial: "NONE" | "PROPORTIONAL" } | null;
  isPYQ: boolean;
  sourceRef: { exam?: string; year?: number } | null;
};

export type RowResult = { row: number; ok: true; question: ImportedQuestion } | { row: number; ok: false; errors: string[] };

const optionId = (i: number) => String.fromCharCode(97 + i); // a, b, c…

function resolveChoice(cell: string, options: string[]): string | null {
  const n = Number(cell);
  if (Number.isInteger(n) && n >= 1 && n <= options.length) return optionId(n - 1);
  const index = options.findIndex((o) => o.toLowerCase() === cell.trim().toLowerCase());
  return index >= 0 ? optionId(index) : null;
}

function buildContent(type: QuestionTypeKey, cells: Record<string, string>, errors: string[]): unknown {
  const options = list(cells.options);
  const correct = cells.correct?.trim() ?? "";
  switch (type) {
    case "MCQ":
    case "MULTIPLE_CORRECT": {
      const picks = type === "MCQ" ? [correct] : list(correct);
      const ids = picks.map((p) => resolveChoice(p, options));
      if (ids.some((id) => id === null)) errors.push(`"correct" must be option numbers (1–${options.length}) or option texts`);
      return { options: options.map((text, i) => ({ id: optionId(i), text })), correctOptionIds: ids.filter(Boolean) };
    }
    case "TRUE_FALSE": {
      const v = correct.toLowerCase();
      if (!["true", "false", "t", "f", "yes", "no"].includes(v)) errors.push('"correct" must be true or false');
      return { correctAnswer: ["true", "t", "yes"].includes(v) };
    }
    case "FILL_BLANK":
      return { acceptedAnswers: list(correct), caseSensitive: false };
    case "NUMERICAL":
      return { correctValue: Number(correct), tolerance: Number(cells.tolerance || 0), ...(cells.unit?.trim() ? { unit: cells.unit.trim() } : {}) };
    case "EQUATION":
      return { correctExpression: correct, tolerance: Number(cells.tolerance || 0) };
    case "MATCH_FOLLOWING": {
      const pairs = options.map((p) => p.split("=").map((s) => s.trim()));
      if (pairs.some((p) => p.length !== 2 || !p[0] || !p[1])) errors.push('"options" must be pairs like "Dog=Bark|Cat=Meow"');
      return {
        left: pairs.map(([l], i) => ({ id: `l${i + 1}`, text: l ?? "" })),
        right: pairs.map(([, r], i) => ({ id: `r${i + 1}`, text: r ?? "" })),
        correctPairs: pairs.map((_, i) => ({ leftId: `l${i + 1}`, rightId: `r${i + 1}` })),
      };
    }
    case "SEQUENCE":
      return { items: options.map((text, i) => ({ id: optionId(i), text })), correctOrder: options.map((_, i) => optionId(i)) };
    case "SHORT_ANSWER":
    case "LONG_ANSWER":
      return correct ? { expectedAnswer: correct } : {};
    case "IMAGE_ANSWER":
      return correct ? { instructions: correct } : {};
  }
}

function parseRubric(cell: string | undefined, errors: string[]) {
  const parts = list(cell);
  if (!parts.length) return null;
  const criteria = parts.map((part, i) => {
    const idx = part.lastIndexOf(":");
    const description = idx > 0 ? part.slice(0, idx).trim() : part;
    const maxMarks = idx > 0 ? Number(part.slice(idx + 1)) : NaN;
    return { id: `c${i + 1}`, description, maxMarks, keyPoints: [] as string[] };
  });
  const parsed = rubricSchema.safeParse({ criteria });
  if (!parsed.success) {
    errors.push('"rubric" must look like "Correct formula:1|Working:2"');
    return null;
  }
  return parsed.data;
}

const numberOr = (cell: string | undefined, fallback: number) => (cell?.trim() ? Number(cell) : fallback);

/** Header-mapped rows → validated questions. Never throws; every problem is reported per row (1-based, header = row 1). */
export function csvRowsToQuestions(rows: string[][]): { results: RowResult[]; headerErrors: string[] } {
  if (!rows.length) return { results: [], headerErrors: ["The file is empty."] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = ["type", "text"].filter((c) => !header.includes(c));
  if (missing.length) return { results: [], headerErrors: [`Missing required column(s): ${missing.join(", ")}`] };
  if (rows.length - 1 > MAX_IMPORT_ROWS) return { results: [], headerErrors: [`Up to ${MAX_IMPORT_ROWS} questions per file.`] };

  const colIndex = new Map(CSV_COLUMNS.map((c) => [c, header.indexOf(c.toLowerCase())]));
  const results: RowResult[] = rows.slice(1).map((raw, i) => {
    const row = i + 2;
    const cells = Object.fromEntries(CSV_COLUMNS.map((c) => [c, colIndex.get(c)! >= 0 ? (raw[colIndex.get(c)!] ?? "") : ""])) as Record<string, string>;
    const errors: string[] = [];

    const type = cells.type.trim().toUpperCase().replace(/[\s-]+/g, "_") as QuestionTypeKey;
    if (!(type in questionContentSchemas)) return { row, ok: false, errors: [`Unknown type "${cells.type}"`] };
    const text = cells.text.trim();
    if (!text) errors.push('"text" is empty');

    const content = buildContent(type, cells, errors);
    const contentCheck = questionContentSchemas[type].safeParse(content);
    if (!contentCheck.success && !errors.length) {
      errors.push(...contentCheck.error.issues.map((issue) => `${issue.path.join(".") || "content"}: ${issue.message}`));
    }

    const difficultyLevel = numberOr(cells.difficultyLevel, 3);
    if (!Number.isInteger(difficultyLevel) || difficultyLevel < 1 || difficultyLevel > 5) errors.push('"difficultyLevel" must be 1–5');

    const cogRaw = cells.cognitiveLevel.trim().toUpperCase();
    const cognitiveLevel = cogRaw ? (COGNITIVE_ALIASES[cogRaw] ?? (COGNITIVE as readonly string[]).find((c) => c === cogRaw)) : "UNDERSTAND";
    if (!cognitiveLevel) errors.push(`Unknown cognitiveLevel "${cells.cognitiveLevel}"`);

    const numbers = z
      .object({ marks: z.number().min(0).max(1000), negativeMarks: z.number().min(0).max(1000), timeSeconds: z.number().int().min(5).max(3600) })
      .safeParse({ marks: numberOr(cells.marks, 1), negativeMarks: numberOr(cells.negativeMarks, 0), timeSeconds: numberOr(cells.timeSeconds, 60) });
    if (!numbers.success) errors.push('"marks", "negativeMarks" or "timeSeconds" is out of range');

    const rubric = parseRubric(cells.rubric, errors);
    const partial = cells.partialCredit.trim().toLowerCase();
    const year = cells.sourceYear.trim() ? Number(cells.sourceYear) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1990 || year > 2100)) errors.push('"sourceYear" must be a year');

    if (errors.length || !contentCheck.success || !numbers.success || !cognitiveLevel) return { row, ok: false, errors };

    return {
      row,
      ok: true,
      question: {
        type,
        text,
        content: contentCheck.data,
        explanation: cells.explanation.trim() || undefined,
        hint: cells.hint.trim() || undefined,
        difficultyLevel,
        cognitiveLevel: cognitiveLevel as ImportedQuestion["cognitiveLevel"],
        defaultMarks: numbers.data.marks,
        defaultNegativeMarks: numbers.data.negativeMarks,
        estimatedTimeSeconds: numbers.data.timeSeconds,
        tags: list(cells.tags),
        rubric,
        markingScheme: ["yes", "y", "true", "proportional"].includes(partial) ? { partial: "PROPORTIONAL" } : partial ? { partial: "NONE" } : null,
        isPYQ: ["yes", "y", "true"].includes(cells.isPYQ.trim().toLowerCase()) || Boolean(cells.sourceExam.trim()),
        sourceRef: cells.sourceExam.trim() || year ? { ...(cells.sourceExam.trim() ? { exam: cells.sourceExam.trim() } : {}), ...(year ? { year } : {}) } : null,
      },
    };
  });
  return { results, headerErrors: [] };
}

/** Inverse of csvRowsToQuestions for export (teacher-only: includes answer keys). */
export function questionToCsvRow(q: {
  type: string;
  text: string;
  content: unknown;
  explanation: string | null;
  hint: string | null;
  difficultyLevel: number;
  cognitiveLevel: string;
  defaultMarks: unknown;
  defaultNegativeMarks: unknown;
  estimatedTimeSeconds: number;
  tags: string[];
  rubric?: unknown;
  markingScheme?: unknown;
  isPYQ?: boolean;
  sourceRef?: unknown;
}): string[] {
  const c = (q.content ?? {}) as Record<string, unknown>;
  const opts = (key: string) => ((c[key] as { id: string; text: string }[] | undefined) ?? []);
  let options = "";
  let correct = "";
  switch (q.type) {
    case "MCQ":
    case "MULTIPLE_CORRECT": {
      const o = opts("options");
      options = o.map((x) => x.text).join("|");
      correct = ((c.correctOptionIds as string[]) ?? []).map((id) => String(o.findIndex((x) => x.id === id) + 1)).join("|");
      break;
    }
    case "TRUE_FALSE":
      correct = String(c.correctAnswer);
      break;
    case "FILL_BLANK":
      correct = ((c.acceptedAnswers as string[]) ?? []).join("|");
      break;
    case "NUMERICAL":
      correct = String(c.correctValue ?? "");
      break;
    case "EQUATION":
      correct = String(c.correctExpression ?? "");
      break;
    case "MATCH_FOLLOWING": {
      const left = opts("left");
      const right = opts("right");
      options = ((c.correctPairs as { leftId: string; rightId: string }[]) ?? [])
        .map((p) => `${left.find((l) => l.id === p.leftId)?.text ?? ""}=${right.find((r) => r.id === p.rightId)?.text ?? ""}`)
        .join("|");
      break;
    }
    case "SEQUENCE": {
      const items = opts("items");
      options = ((c.correctOrder as string[]) ?? []).map((id) => items.find((i) => i.id === id)?.text ?? "").join("|");
      break;
    }
    case "SHORT_ANSWER":
    case "LONG_ANSWER":
      correct = String(c.expectedAnswer ?? "");
      break;
    case "IMAGE_ANSWER":
      correct = String(c.instructions ?? "");
      break;
  }
  const rubric = rubricSchema.safeParse(q.rubric);
  const scheme = (q.markingScheme ?? null) as { partial?: string } | null;
  const ref = (q.sourceRef ?? null) as { exam?: string; year?: number } | null;
  return [
    q.type,
    q.text,
    options,
    correct,
    q.explanation ?? "",
    q.hint ?? "",
    String(q.difficultyLevel),
    q.cognitiveLevel,
    String(q.defaultMarks),
    String(q.defaultNegativeMarks),
    String(q.estimatedTimeSeconds),
    q.tags.join("|"),
    q.type === "NUMERICAL" || q.type === "EQUATION" ? String(c.tolerance ?? 0) : "",
    q.type === "NUMERICAL" ? String(c.unit ?? "") : "",
    rubric.success ? rubric.data.criteria.map((cr) => `${cr.description}:${cr.maxMarks}`).join("|") : "",
    scheme?.partial === "PROPORTIONAL" ? "yes" : scheme?.partial === "NONE" ? "no" : "",
    q.isPYQ ? "yes" : "",
    ref?.exam ?? "",
    ref?.year ? String(ref.year) : "",
  ];
}
