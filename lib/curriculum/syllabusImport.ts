import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import type { Prisma, SyllabusStatus } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { withCurriculumStorage } from "@/lib/curriculum/errors";
import {
  CREATABLE_SUBJECTS,
  canonicalSubjectSlug,
  normalizeSyllabus,
  syllabusFileSchema,
  type NormalizedSyllabus,
  type SyllabusFile,
} from "@/lib/curriculum/syllabusFile";

/**
 * Bulk syllabus import (JSON/CSV → drafts) and export (all syllabi, grouped
 * board → class → subject → chapter → topic → subtopic).
 *
 * Import never touches a published (ACTIVE) or ARCHIVED syllabus:
 * - nothing exists for board+class+subject+year → create version 1 as DRAFT;
 * - a DRAFT exists and nothing uses its chapters/topics yet → replace its tree;
 * - only ACTIVE/ARCHIVED exist → create the next version as a DRAFT;
 * - a DRAFT exists but questions/classes/results already point at it → refuse
 *   (edit it by hand, or archive it first).
 * Everything lands as DRAFT, so a person checks it before students see it.
 */

type Actor = { id: string };

export type PlannedSyllabus = {
  board: string;
  academicYear: string;
  classLevel: number;
  subject: string;
  subjectSlug: string;
  action: "CREATE" | "REPLACE_DRAFT" | "NEW_VERSION" | "ERROR";
  createsSubject: boolean;
  chapters: number;
  topics: number;
  subtopics: number;
  objectives: number;
  syllabusId?: string;
  error?: string;
};

export type ImportReport = { planned: PlannedSyllabus[]; warnings: string[]; errors: string[]; committed: boolean };

function counts(s: NormalizedSyllabus) {
  let topics = 0;
  let subtopics = 0;
  let objectives = 0;
  for (const c of s.chapters) {
    for (const t of c.topics) {
      topics += 1;
      objectives += t.objectives.length;
      subtopics += t.subtopics.length;
      for (const st of t.subtopics) objectives += st.objectives.length;
    }
  }
  return { chapters: s.chapters.length, topics, subtopics, objectives };
}

export function importSyllabi(
  rawFiles: unknown[],
  actor: Actor,
  options: { commit: boolean; createSubjects: boolean },
): Promise<ImportReport> {
  return withCurriculumStorage(async () => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const files: SyllabusFile[] = [];
    rawFiles.forEach((raw, i) => {
      const parsed = syllabusFileSchema.safeParse(raw);
      if (parsed.success) files.push(parsed.data);
      else errors.push(`File ${i + 1}: ${parsed.error.issues.slice(0, 5).map((iss) => `${iss.path.join(".")}: ${iss.message}`).join("; ")}`);
    });

    const [boards, years, subjects] = await Promise.all([
      prisma.board.findMany({ select: { id: true, code: true, isActive: true } }),
      prisma.academicYear.findMany({ select: { id: true, label: true } }),
      prisma.subject.findMany({ select: { id: true, slug: true, name: true } }),
    ]);
    const boardByCode = new Map(boards.map((b) => [b.code.toUpperCase(), b]));
    const yearByLabel = new Map(years.map((y) => [y.label, y]));
    const subjectBySlug = new Map(subjects.map((s) => [s.slug, s]));
    for (const s of subjects) subjectBySlug.set(s.name.toLowerCase(), s);

    type Work = { plan: PlannedSyllabus; tree: NormalizedSyllabus; boardId: string; yearId: string; existingDraftId: string | null; nextVersion: number };
    const work: Work[] = [];
    const seen = new Set<string>();

    for (const file of files) {
      const board = boardByCode.get(file.board.toUpperCase());
      const year = yearByLabel.get(file.academicYear);
      for (const doc of file.syllabi) {
        const { syllabus, warnings: w } = normalizeSyllabus(doc);
        warnings.push(...w);
        const slug = canonicalSubjectSlug(doc.subject);
        const subject = subjectBySlug.get(slug) ?? subjectBySlug.get(doc.subject.toLowerCase());
        const creatable = !subject && options.createSubjects && CREATABLE_SUBJECTS[slug];
        const plan: PlannedSyllabus = {
          board: file.board.toUpperCase(),
          academicYear: file.academicYear,
          classLevel: doc.classLevel,
          subject: subject?.name ?? CREATABLE_SUBJECTS[slug]?.name ?? doc.subject,
          subjectSlug: slug,
          action: "CREATE",
          createsSubject: Boolean(creatable),
          ...counts(syllabus),
        };
        const key = `${plan.board}|${plan.academicYear}|${plan.classLevel}|${slug}`;
        const fail = (message: string) => work.push({ plan: { ...plan, action: "ERROR", error: message }, tree: syllabus, boardId: "", yearId: "", existingDraftId: null, nextVersion: 1 });

        if (seen.has(key)) {
          fail("This board/class/subject/year appears twice in the upload.");
          continue;
        }
        seen.add(key);
        if (!board) {
          fail(`Unknown board “${file.board}”. Add it under Admin → Curriculum → Boards first.`);
          continue;
        }
        if (!board.isActive) {
          fail(`Board ${board.code} is hidden; activate it first.`);
          continue;
        }
        if (!year) {
          fail(`Unknown academic year “${file.academicYear}”.`);
          continue;
        }
        if (!subject && !creatable) {
          fail(
            CREATABLE_SUBJECTS[slug]
              ? `Subject “${doc.subject}” doesn't exist yet — tick “create missing subjects” to add it.`
              : `Unknown subject “${doc.subject}”.`,
          );
          continue;
        }

        let existingDraftId: string | null = null;
        let nextVersion = 1;
        if (subject) {
          const existing = await prisma.syllabus.findMany({
            where: { boardId: board.id, classLevel: doc.classLevel, subjectId: subject.id, academicYearId: year.id },
            select: { id: true, status: true, version: true },
            orderBy: { version: "desc" },
          });
          nextVersion = (existing[0]?.version ?? 0) + 1;
          const draft = existing.find((e) => e.status === ("DRAFT" as SyllabusStatus));
          if (draft) {
            const used = await draftInUse(draft.id);
            if (used) {
              fail(`A draft for this already exists and is in use (${used}). Edit it by hand or archive it first.`);
              continue;
            }
            existingDraftId = draft.id;
            plan.action = "REPLACE_DRAFT";
            plan.syllabusId = draft.id;
          } else if (existing.length) {
            plan.action = "NEW_VERSION";
          }
        }
        work.push({ plan, tree: syllabus, boardId: board.id, yearId: year.id, existingDraftId, nextVersion });
      }
    }

    const report: ImportReport = { planned: work.map((w) => w.plan), warnings, errors, committed: false };
    if (!options.commit || errors.length || work.some((w) => w.plan.action === "ERROR")) return report;

    for (const w of work) {
      let subjectId = subjectBySlug.get(w.plan.subjectSlug)?.id;
      if (!subjectId) {
        const def = CREATABLE_SUBJECTS[w.plan.subjectSlug];
        const created = await prisma.subject.upsert({
          where: { slug: w.plan.subjectSlug },
          update: {},
          create: { slug: w.plan.subjectSlug, name: def.name, shortDescription: def.shortDescription, icon: def.icon, isPublished: true },
        });
        subjectId = created.id;
        subjectBySlug.set(w.plan.subjectSlug, { id: created.id, slug: created.slug, name: created.name });
      }
      w.plan.syllabusId = await writeTree({ ...w, subjectId }, actor);
    }
    await recordAuditLog({
      actorId: actor.id,
      action: "SYLLABUS_IMPORTED",
      resourceType: "Syllabus",
      metadata: { syllabi: work.length, created: work.filter((w) => w.plan.action === "CREATE").length, replaced: work.filter((w) => w.plan.action === "REPLACE_DRAFT").length },
    });
    report.committed = true;
    return report;
  });
}

async function draftInUse(syllabusId: string): Promise<string | null> {
  const where = { OR: [{ chapter: { syllabusId } }, { topic: { chapter: { syllabusId } } }] };
  const [questions, bookings, mastery] = await Promise.all([
    prisma.question.count({ where }),
    prisma.booking.count({ where: { topic: { chapter: { syllabusId } } } }),
    prisma.topicMastery.count({ where: { topic: { chapter: { syllabusId } } } }),
  ]);
  const parts = [questions && `${questions} questions`, bookings && `${bookings} classes`, mastery && `${mastery} mastery records`].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** Writes one syllabus tree in a single transaction with pre-generated ids (a few createMany calls, not one per row). */
async function writeTree(
  w: { plan: PlannedSyllabus; tree: NormalizedSyllabus; boardId: string; yearId: string; existingDraftId: string | null; nextVersion: number; subjectId: string },
  actor: Actor,
): Promise<string> {
  return prisma.$transaction(
    async (tx) => {
      let syllabusId = w.existingDraftId;
      if (syllabusId) {
        await tx.chapter.deleteMany({ where: { syllabusId } });
        await tx.syllabus.update({ where: { id: syllabusId }, data: { title: w.tree.title, notes: w.tree.notes } });
      } else {
        const created = await tx.syllabus.create({
          data: {
            boardId: w.boardId,
            classLevel: w.tree.classLevel,
            subjectId: w.subjectId,
            academicYearId: w.yearId,
            version: w.nextVersion,
            title: w.tree.title,
            notes: w.tree.notes,
            createdById: actor.id,
          },
        });
        syllabusId = created.id;
      }

      const chapters: Prisma.ChapterCreateManyInput[] = [];
      const topics: Prisma.TopicCreateManyInput[] = [];
      const subtopics: Prisma.TopicCreateManyInput[] = [];
      const objectives: Prisma.LearningObjectiveCreateManyInput[] = [];
      w.tree.chapters.forEach((c, ci) => {
        const chapterId = randomUUID();
        chapters.push({ id: chapterId, syllabusId: syllabusId!, subjectId: w.subjectId, name: c.name, order: ci, createdById: actor.id });
        c.topics.forEach((t, ti) => {
          const topicId = randomUUID();
          topics.push({ id: topicId, chapterId, name: t.name, order: ti, conceptKey: t.conceptKey, createdById: actor.id });
          t.objectives.forEach((statement, oi) => objectives.push({ topicId, code: `LO${oi + 1}`, statement, order: oi }));
          t.subtopics.forEach((st, si) => {
            const subId = randomUUID();
            subtopics.push({ id: subId, chapterId, parentTopicId: topicId, name: st.name, order: si, createdById: actor.id });
            st.objectives.forEach((statement, oi) => objectives.push({ topicId: subId, code: `LO${oi + 1}`, statement, order: oi }));
          });
        });
      });
      if (chapters.length) await tx.chapter.createMany({ data: chapters });
      if (topics.length) await tx.topic.createMany({ data: topics });
      if (subtopics.length) await tx.topic.createMany({ data: subtopics });
      if (objectives.length) await tx.learningObjective.createMany({ data: objectives });
      return syllabusId!;
    },
    { timeout: 60_000 },
  );
}

/** Export: every matching syllabus as SyllabusFile documents (one per board+year), in board → class → subject order. */
export function exportSyllabi(filter: { boardId?: string; classLevel?: number; subjectId?: string; academicYearId?: string; statuses: SyllabusStatus[] }) {
  return withCurriculumStorage(async () => {
    const rows = await prisma.syllabus.findMany({
      where: {
        status: { in: filter.statuses },
        ...(filter.boardId ? { boardId: filter.boardId } : {}),
        ...(filter.classLevel ? { classLevel: filter.classLevel } : {}),
        ...(filter.subjectId ? { subjectId: filter.subjectId } : {}),
        ...(filter.academicYearId ? { academicYearId: filter.academicYearId } : {}),
      },
      orderBy: [{ board: { order: "asc" } }, { classLevel: "asc" }, { subject: { name: "asc" } }, { version: "desc" }],
      select: {
        id: true,
        classLevel: true,
        version: true,
        status: true,
        title: true,
        notes: true,
        board: { select: { code: true, name: true } },
        subject: { select: { slug: true, name: true } },
        academicYear: { select: { label: true } },
        chapters: {
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: {
            name: true,
            topics: {
              orderBy: [{ order: "asc" }, { name: "asc" }],
              select: {
                id: true,
                name: true,
                parentTopicId: true,
                conceptKey: true,
                learningObjectives: { orderBy: [{ order: "asc" }, { code: "asc" }], select: { statement: true } },
              },
            },
          },
        },
      },
      take: 1000,
    });

    // Keep one syllabus per board/class/subject/year: ACTIVE if present, else the newest version.
    const picked = new Map<string, (typeof rows)[number]>();
    for (const r of rows) {
      const key = `${r.board.code}|${r.academicYear.label}|${r.classLevel}|${r.subject.slug}`;
      const current = picked.get(key);
      if (!current || (r.status === "ACTIVE" && current.status !== "ACTIVE")) picked.set(key, r);
    }

    const files = new Map<string, SyllabusFile & { syllabi: (SyllabusFile["syllabi"][number] & { status: string; version: number; boardName: string; subjectName: string })[] }>();
    for (const r of picked.values()) {
      const key = `${r.board.code}|${r.academicYear.label}`;
      const file = files.get(key) ?? { board: r.board.code, academicYear: r.academicYear.label, syllabi: [] };
      files.set(key, file);
      file.syllabi.push({
        classLevel: r.classLevel,
        subject: r.subject.slug,
        subjectName: r.subject.name,
        boardName: r.board.name,
        status: r.status,
        version: r.version,
        ...(r.title ? { title: r.title } : {}),
        ...(r.notes ? { notes: r.notes } : {}),
        chapters: r.chapters.map((c) => {
          const roots = c.topics.filter((t) => !t.parentTopicId);
          return {
            name: c.name,
            topics: roots.map((t) => {
              const subs = c.topics.filter((s) => s.parentTopicId === t.id);
              const objectives = t.learningObjectives.map((o) => o.statement);
              return !subs.length && !objectives.length && !t.conceptKey
                ? t.name
                : {
                    name: t.name,
                    ...(t.conceptKey ? { conceptKey: t.conceptKey } : {}),
                    ...(objectives.length ? { objectives } : {}),
                    ...(subs.length
                      ? {
                          subtopics: subs.map((s) => {
                            const so = s.learningObjectives.map((o) => o.statement);
                            return so.length ? { name: s.name, objectives: so } : s.name;
                          }),
                        }
                      : {}),
                  };
            }),
          };
        }),
      });
    }
    return [...files.values()].sort((a, b) => a.board.localeCompare(b.board) || a.academicYear.localeCompare(b.academicYear));
  });
}
