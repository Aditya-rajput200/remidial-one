/**
 * Copies the curriculum and question bank from the main database into the
 * separate content database (DATABASE_URL_Questions), schema `content`.
 *
 * - One-way mirror: main DB → content DB. The app never reads the copy, so
 *   the main DB stays the source of truth and editing happens in the app.
 * - Idempotent: upserts every row by its main-DB id and deletes rows that no
 *   longer exist in the main DB, all in one transaction (readers never see a
 *   half-synced copy). Safe to re-run any time.
 * - Curriculum + questions only. No users, students, attempts, results,
 *   mastery or other personal data are copied; authors are not identified.
 * - Everything lives in its own `content` schema, so it can't collide with
 *   other tables in that database.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/sync-content-db.ts [--dry-run]
 */
import "dotenv/config";
import pg from "pg";
import { prisma } from "@/lib/db/prisma";

const DDL = `
CREATE SCHEMA IF NOT EXISTS content;

CREATE TABLE IF NOT EXISTS content.boards (
  id text PRIMARY KEY, code text NOT NULL, name text NOT NULL, kind text NOT NULL, is_active boolean NOT NULL, sort_order int NOT NULL
);
CREATE TABLE IF NOT EXISTS content.academic_years (
  id text PRIMARY KEY, label text NOT NULL, starts_on date NOT NULL, ends_on date NOT NULL, is_current boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS content.subjects (
  id text PRIMARY KEY, slug text NOT NULL, name text NOT NULL
);
CREATE TABLE IF NOT EXISTS content.syllabi (
  id text PRIMARY KEY,
  board_id text NOT NULL REFERENCES content.boards(id) ON DELETE CASCADE,
  class_level smallint NOT NULL,
  subject_id text NOT NULL REFERENCES content.subjects(id) ON DELETE CASCADE,
  academic_year_id text NOT NULL REFERENCES content.academic_years(id) ON DELETE CASCADE,
  version int NOT NULL, status text NOT NULL, title text, notes text,
  published_at timestamptz, updated_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS content.chapters (
  id text PRIMARY KEY,
  syllabus_id text REFERENCES content.syllabi(id) ON DELETE CASCADE,
  subject_id text NOT NULL REFERENCES content.subjects(id) ON DELETE CASCADE,
  name text NOT NULL, sort_order int NOT NULL
);
CREATE TABLE IF NOT EXISTS content.topics (
  id text PRIMARY KEY,
  chapter_id text NOT NULL REFERENCES content.chapters(id) ON DELETE CASCADE,
  parent_topic_id text,
  name text NOT NULL, sort_order int NOT NULL, concept_key text
);
CREATE TABLE IF NOT EXISTS content.learning_objectives (
  id text PRIMARY KEY,
  topic_id text NOT NULL REFERENCES content.topics(id) ON DELETE CASCADE,
  code text NOT NULL, statement text NOT NULL, cognitive_level text, sort_order int NOT NULL
);
CREATE TABLE IF NOT EXISTS content.topic_prerequisites (
  topic_id text NOT NULL, prerequisite_topic_id text NOT NULL,
  PRIMARY KEY (topic_id, prerequisite_topic_id)
);
CREATE TABLE IF NOT EXISTS content.questions (
  id text PRIMARY KEY,
  subject_id text, chapter_id text, topic_id text,
  status text NOT NULL, source text NOT NULL, is_archived boolean NOT NULL,
  current_version_id text, reviewed_version_id text, variant_group_id text,
  created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS content.question_versions (
  id text PRIMARY KEY,
  question_id text NOT NULL REFERENCES content.questions(id) ON DELETE CASCADE,
  version_no int NOT NULL, review_status text NOT NULL, type text NOT NULL,
  text text NOT NULL, content jsonb NOT NULL, media jsonb,
  hint text, explanation text, worked_solution text, rubric jsonb, marking_scheme jsonb,
  passage_title text, passage text,
  difficulty_level smallint NOT NULL, cognitive_level text NOT NULL, skills text[] NOT NULL,
  estimated_time_seconds int NOT NULL, default_marks numeric(6,2) NOT NULL, default_negative_marks numeric(6,2) NOT NULL,
  is_pyq boolean NOT NULL, source_ref jsonb, content_hash text,
  objective_ids text[] NOT NULL,
  created_at timestamptz NOT NULL, reviewed_at timestamptz
);
CREATE TABLE IF NOT EXISTS content.sync_runs (
  id bigserial PRIMARY KEY, finished_at timestamptz NOT NULL DEFAULT now(), counts jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS syllabi_lookup_idx ON content.syllabi (board_id, class_level, subject_id, academic_year_id);
CREATE INDEX IF NOT EXISTS chapters_syllabus_idx ON content.chapters (syllabus_id);
CREATE INDEX IF NOT EXISTS topics_chapter_idx ON content.topics (chapter_id);
CREATE INDEX IF NOT EXISTS questions_topic_idx ON content.questions (topic_id);
CREATE INDEX IF NOT EXISTS question_versions_question_idx ON content.question_versions (question_id);
`;

/** Rows keyed by snake_case column name; `json_populate_recordset` maps them onto the table type. */
type Row = Record<string, unknown>;

async function loadSource() {
  const [boards, years, subjects, syllabi, chapters, topics, objectives, prereqs, questions, versions] = await Promise.all([
    prisma.board.findMany(),
    prisma.academicYear.findMany(),
    prisma.subject.findMany({ select: { id: true, slug: true, name: true } }),
    prisma.syllabus.findMany(),
    // Syllabus chapters plus the legacy (syllabus-less) catalog questions still point at.
    prisma.chapter.findMany(),
    prisma.topic.findMany(),
    prisma.learningObjective.findMany(),
    prisma.topicPrerequisite.findMany(),
    prisma.question.findMany(),
    prisma.questionVersion.findMany({ include: { objectives: { select: { objectiveId: true } } } }),
  ]);
  const tables: Record<string, Row[]> = {
    boards: boards.map((b) => ({ id: b.id, code: b.code, name: b.name, kind: b.kind, is_active: b.isActive, sort_order: b.order })),
    academic_years: years.map((y) => ({ id: y.id, label: y.label, starts_on: y.startsOn, ends_on: y.endsOn, is_current: y.isCurrent })),
    subjects: subjects.map((s) => ({ id: s.id, slug: s.slug, name: s.name })),
    syllabi: syllabi.map((s) => ({
      id: s.id, board_id: s.boardId, class_level: s.classLevel, subject_id: s.subjectId, academic_year_id: s.academicYearId,
      version: s.version, status: s.status, title: s.title, notes: s.notes, published_at: s.publishedAt, updated_at: s.updatedAt,
    })),
    chapters: chapters.map((c) => ({ id: c.id, syllabus_id: c.syllabusId, subject_id: c.subjectId, name: c.name, sort_order: c.order })),
    topics: topics.map((t) => ({ id: t.id, chapter_id: t.chapterId, parent_topic_id: t.parentTopicId, name: t.name, sort_order: t.order, concept_key: t.conceptKey })),
    learning_objectives: objectives.map((o) => ({ id: o.id, topic_id: o.topicId, code: o.code, statement: o.statement, cognitive_level: o.cognitiveLevel, sort_order: o.order })),
    topic_prerequisites: prereqs.map((p) => ({ topic_id: p.topicId, prerequisite_topic_id: p.prerequisiteTopicId })),
    questions: questions.map((q) => ({
      id: q.id, subject_id: q.subjectId, chapter_id: q.chapterId, topic_id: q.topicId, status: q.status, source: q.source,
      is_archived: q.isArchived, current_version_id: q.currentVersionId, reviewed_version_id: q.reviewedVersionId,
      variant_group_id: q.variantGroupId, created_at: q.createdAt, updated_at: q.updatedAt,
    })),
    question_versions: versions.map((v) => ({
      id: v.id, question_id: v.questionId, version_no: v.versionNo, review_status: v.reviewStatus, type: v.type, text: v.text,
      content: v.content, media: v.media, hint: v.hint, explanation: v.explanation, worked_solution: v.workedSolution,
      rubric: v.rubric, marking_scheme: v.markingScheme, passage_title: v.passageTitle, passage: v.passage,
      difficulty_level: v.difficultyLevel, cognitive_level: v.cognitiveLevel, skills: v.skills,
      estimated_time_seconds: v.estimatedTimeSeconds, default_marks: Number(v.defaultMarks), default_negative_marks: Number(v.defaultNegativeMarks),
      is_pyq: v.isPYQ, source_ref: v.sourceRef, content_hash: v.contentHash, objective_ids: v.objectives.map((o) => o.objectiveId),
      created_at: v.createdAt, reviewed_at: v.reviewedAt,
    })),
  };
  return tables;
}

/** Parents before children for upserts; children before parents for deletes. */
const ORDER = ["boards", "academic_years", "subjects", "syllabi", "chapters", "topics", "learning_objectives", "topic_prerequisites", "questions", "question_versions"];
const KEYS: Record<string, string[]> = { topic_prerequisites: ["topic_id", "prerequisite_topic_id"] };

async function mirror(client: pg.PoolClient, table: string, rows: Row[]) {
  const keys = KEYS[table] ?? ["id"];
  const cols = (await client.query(`select column_name from information_schema.columns where table_schema='content' and table_name=$1 order by ordinal_position`, [table])).rows.map(
    (r: { column_name: string }) => r.column_name,
  );
  const quoted = cols.map((c: string) => `"${c}"`).join(", ");
  const updates = cols.filter((c: string) => !keys.includes(c)).map((c: string) => `"${c}" = excluded."${c}"`);
  const payload = JSON.stringify(rows);
  // Delete what no longer exists in the main DB.
  const keyExpr = keys.map((k) => `t."${k}"`).join(", ");
  const srcKeyExpr = keys.map((k) => `s."${k}"`).join(", ");
  const deleted = await client.query(
    `delete from content."${table}" t where (${keyExpr}) not in (select ${srcKeyExpr} from json_populate_recordset(null::content."${table}", $1::json) s)`,
    [payload],
  );
  const upserted = rows.length
    ? await client.query(
        `insert into content."${table}" (${quoted}) select ${quoted} from json_populate_recordset(null::content."${table}", $1::json)
         on conflict (${keys.map((k) => `"${k}"`).join(", ")}) ${updates.length ? `do update set ${updates.join(", ")}` : "do nothing"}`,
        [payload],
      )
    : { rowCount: 0 };
  return { rows: rows.length, deleted: deleted.rowCount ?? 0, upserted: upserted.rowCount ?? 0 };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const target = process.env.DATABASE_URL_Questions;
  if (!target) throw new Error("DATABASE_URL_Questions is not set in .env");
  if (target === process.env.DATABASE_URL) throw new Error("DATABASE_URL_Questions points at the main database — refusing to sync onto itself.");

  const tables = await loadSource();
  for (const t of ORDER) console.log(`${t.padEnd(20)} ${tables[t].length} rows`);
  if (dryRun) {
    console.log("Dry run — nothing written. Remove --dry-run to sync.");
    return;
  }

  const pool = new pg.Pool({ connectionString: target, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(DDL);
    // Parents first: a parent's delete cascades to its children (ON DELETE
    // CASCADE), and parent upserts land before the children that reference them.
    const counts: Record<string, unknown> = {};
    for (const t of ORDER) counts[t] = await mirror(client, t, tables[t]);
    await client.query(`insert into content.sync_runs (counts) values ($1)`, [JSON.stringify(counts)]);
    await client.query("COMMIT");
    for (const [t, c] of Object.entries(counts)) console.log(`${t.padEnd(20)} ${JSON.stringify(c)}`);
    console.log("Synced to the content database (schema `content`).");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message.replace(/postgres(ql)?:\/\/\S+/g, "<url>") : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
