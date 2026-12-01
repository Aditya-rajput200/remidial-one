import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { SyllabusStatus } from "@/lib/generated/prisma/enums";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { CurriculumConflictError, CurriculumNotFoundError, CurriculumValidationError, withCurriculumStorage } from "@/lib/curriculum/errors";
import { canApplyOp, canDeleteSyllabus, canPublish } from "@/lib/curriculum/policy";
import { nestTopics, nextSequentialCode, reorderBySwap, wouldCreatePrerequisiteCycle } from "@/lib/curriculum/graph";
import { classLabel } from "@/lib/curriculum/stage";
import type { SyllabusOp } from "@/lib/validation/curriculum";

type Actor = { id: string };

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Short human label used in prerequisite pickers and audit metadata: "CBSE · Class 7 · Mathematics · 2026-27 v1". */
export function syllabusLabel(s: {
  classLevel: number;
  version: number;
  board: { code: string };
  subject: { name: string };
  academicYear: { label: string };
}): string {
  return `${s.board.code} · ${classLabel(s.classLevel)} · ${s.subject.name} · ${s.academicYear.label} v${s.version}`;
}

const syllabusHeaderInclude = {
  board: { select: { id: true, code: true, name: true } },
  subject: { select: { id: true, name: true, slug: true } },
  academicYear: { select: { id: true, label: true, isCurrent: true } },
} satisfies Prisma.SyllabusInclude;

// ---------------------------------------------------------------------------
// Catalog (boards / years / subjects)
// ---------------------------------------------------------------------------

export function getCurriculumCatalog(options: { includeInactiveBoards?: boolean } = {}) {
  return withCurriculumStorage(async () => {
    const [boards, academicYears, subjects] = await Promise.all([
      prisma.board.findMany({
        where: options.includeInactiveBoards ? undefined : { isActive: true },
        orderBy: [{ order: "asc" }, { name: "asc" }],
      }),
      prisma.academicYear.findMany({ orderBy: { startsOn: "desc" } }),
      prisma.subject.findMany({
        where: { isPublished: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, icon: true },
      }),
    ]);
    return { boards, academicYears, subjects };
  });
}

// ---------------------------------------------------------------------------
// Syllabus CRUD + lifecycle
// ---------------------------------------------------------------------------

export function listSyllabi(filter: {
  boardId?: string;
  classLevel?: number;
  subjectId?: string;
  academicYearId?: string;
  status?: SyllabusStatus;
}) {
  return withCurriculumStorage(async () => {
    const rows = await prisma.syllabus.findMany({
      where: filter,
      orderBy: [{ classLevel: "asc" }, { subject: { name: "asc" } }, { version: "desc" }],
      include: { ...syllabusHeaderInclude, _count: { select: { chapters: true } } },
      take: 500,
    });
    return rows.map(({ _count, ...s }) => ({ ...s, chapterCount: _count.chapters, label: syllabusLabel(s) }));
  });
}

async function loadSyllabus(id: string) {
  const syllabus = await prisma.syllabus.findUnique({ where: { id }, include: syllabusHeaderInclude });
  if (!syllabus) throw new CurriculumNotFoundError("Syllabus not found");
  return syllabus;
}

async function assertCatalogRefs(input: { boardId: string; subjectId: string; academicYearId: string }) {
  const [board, subject, year] = await Promise.all([
    prisma.board.findUnique({ where: { id: input.boardId }, select: { isActive: true } }),
    prisma.subject.findUnique({ where: { id: input.subjectId }, select: { id: true } }),
    prisma.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } }),
  ]);
  if (!board) throw new CurriculumValidationError("Unknown board");
  if (!board.isActive) throw new CurriculumValidationError("That board is inactive. Re-activate it first.");
  if (!subject) throw new CurriculumValidationError("Unknown subject");
  if (!year) throw new CurriculumValidationError("Unknown academic year");
}

async function nextVersionFor(
  db: Prisma.TransactionClient | typeof prisma,
  key: { boardId: string; classLevel: number; subjectId: string; academicYearId: string },
) {
  const latest = await db.syllabus.aggregate({ where: key, _max: { version: true } });
  return (latest._max.version ?? 0) + 1;
}

export function createSyllabus(
  input: { boardId: string; classLevel: number; subjectId: string; academicYearId: string; title: string | null; notes: string | null },
  actor: Actor,
) {
  return withCurriculumStorage(async () => {
    await assertCatalogRefs(input);
    const key = { boardId: input.boardId, classLevel: input.classLevel, subjectId: input.subjectId, academicYearId: input.academicYearId };
    try {
      const syllabus = await prisma.syllabus.create({
        data: { ...key, version: await nextVersionFor(prisma, key), title: input.title, notes: input.notes, createdById: actor.id },
        include: syllabusHeaderInclude,
      });
      await recordAuditLog({
        actorId: actor.id,
        action: AUDIT_ACTIONS.SYLLABUS_CREATED,
        resourceType: "Syllabus",
        resourceId: syllabus.id,
        metadata: { label: syllabusLabel(syllabus) },
      });
      return syllabus;
    } catch (error) {
      if (isUniqueViolation(error)) throw new CurriculumConflictError("Someone just created that syllabus version — refresh and try again.");
      throw error;
    }
  });
}

export function updateSyllabus(id: string, input: { title?: string | null; notes?: string | null }, actor: Actor) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(id);
    if (syllabus.status === "ARCHIVED") throw new CurriculumConflictError("This syllabus is archived and read-only.");
    const updated = await prisma.syllabus.update({ where: { id }, data: input, include: syllabusHeaderInclude });
    await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.SYLLABUS_UPDATED, resourceType: "Syllabus", resourceId: id });
    return updated;
  });
}

/** Rows elsewhere in the app that point at these chapters/topics and would block (or be orphaned by) a delete. */
async function countDependents(where: { chapterIds?: string[]; topicIds?: string[] }) {
  const chapterIds = where.chapterIds ?? [];
  const topicIds = where.topicIds ?? [];
  const [questions, bookings, topicMetrics, chapterMetrics] = await Promise.all([
    prisma.question.count({
      where: { OR: [{ chapterId: { in: chapterIds } }, { topicId: { in: topicIds } }] },
    }),
    topicIds.length ? prisma.booking.count({ where: { topicId: { in: topicIds } } }) : 0,
    topicIds.length ? prisma.topicMetric.count({ where: { topicId: { in: topicIds } } }) : 0,
    chapterIds.length ? prisma.chapterMetric.count({ where: { chapterId: { in: chapterIds } } }) : 0,
  ]);
  return { questions, bookings, metrics: topicMetrics + chapterMetrics, total: questions + bookings + topicMetrics + chapterMetrics };
}

function describeDependents(d: { questions: number; bookings: number; metrics: number }): string {
  const parts = [
    d.questions && `${d.questions} question${d.questions === 1 ? "" : "s"}`,
    d.bookings && `${d.bookings} class${d.bookings === 1 ? "" : "es"}`,
    d.metrics && `${d.metrics} result record${d.metrics === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return parts.join(", ");
}

export function deleteSyllabus(id: string, actor: Actor) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(id);
    if (!canDeleteSyllabus(syllabus.status)) {
      throw new CurriculumConflictError("Only a draft syllabus can be deleted. Archive a published one instead.");
    }
    const chapters = await prisma.chapter.findMany({ where: { syllabusId: id }, select: { id: true, topics: { select: { id: true } } } });
    const dependents = await countDependents({
      chapterIds: chapters.map((c) => c.id),
      topicIds: chapters.flatMap((c) => c.topics.map((t) => t.id)),
    });
    if (dependents.total > 0) {
      throw new CurriculumConflictError(`This draft is already used by ${describeDependents(dependents)}, so it can't be deleted. Archive it instead.`);
    }
    await prisma.syllabus.delete({ where: { id } });
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.SYLLABUS_DELETED,
      resourceType: "Syllabus",
      resourceId: id,
      metadata: { label: syllabusLabel(syllabus) },
    });
  });
}

/**
 * DRAFT → ACTIVE. Any other ACTIVE version for the same board/class/subject/
 * year is archived in the same transaction, so students' scope flips to the
 * new version atomically. The partial unique index Syllabus_one_active_key is
 * the backstop if two admins publish at once.
 */
export function publishSyllabus(id: string, actor: Actor) {
  return withCurriculumStorage(async () => {
    try {
      const published = await prisma.$transaction(async (tx) => {
        const syllabus = await tx.syllabus.findUnique({ where: { id }, include: syllabusHeaderInclude });
        if (!syllabus) throw new CurriculumNotFoundError("Syllabus not found");
        const [chapterCount, topicCount] = await Promise.all([
          tx.chapter.count({ where: { syllabusId: id } }),
          tx.topic.count({ where: { chapter: { syllabusId: id } } }),
        ]);
        const check = canPublish({ status: syllabus.status, chapterCount, topicCount });
        if (!check.ok) throw new CurriculumValidationError(check.reason);

        const now = new Date();
        const superseded = await tx.syllabus.findMany({
          where: {
            boardId: syllabus.boardId,
            classLevel: syllabus.classLevel,
            subjectId: syllabus.subjectId,
            academicYearId: syllabus.academicYearId,
            status: "ACTIVE",
            NOT: { id },
          },
          select: { id: true },
        });
        if (superseded.length) {
          await tx.syllabus.updateMany({
            where: { id: { in: superseded.map((s) => s.id) } },
            data: { status: "ARCHIVED", archivedAt: now },
          });
        }
        const updated = await tx.syllabus.update({
          where: { id },
          data: { status: "ACTIVE", publishedAt: now, publishedById: actor.id, archivedAt: null },
          include: syllabusHeaderInclude,
        });
        return { syllabus: updated, supersededIds: superseded.map((s) => s.id) };
      });
      await recordAuditLog({
        actorId: actor.id,
        action: AUDIT_ACTIONS.SYLLABUS_PUBLISHED,
        resourceType: "Syllabus",
        resourceId: id,
        metadata: { label: syllabusLabel(published.syllabus), supersededIds: published.supersededIds },
      });
      return published;
    } catch (error) {
      if (isUniqueViolation(error)) throw new CurriculumConflictError("Another version was published at the same moment — refresh and try again.");
      throw error;
    }
  });
}

export function archiveSyllabus(id: string, actor: Actor) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(id);
    if (syllabus.status === "ARCHIVED") return syllabus;
    const updated = await prisma.syllabus.update({
      where: { id },
      data: { status: "ARCHIVED", archivedAt: new Date() },
      include: syllabusHeaderInclude,
    });
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.SYLLABUS_ARCHIVED,
      resourceType: "Syllabus",
      resourceId: id,
      metadata: { label: syllabusLabel(syllabus), previousStatus: syllabus.status },
    });
    return updated;
  });
}

/**
 * Deep copy into a new DRAFT: same year as the next version, or another year
 * as version N there. Chapters, topics (with subtopic links), objectives,
 * misconceptions and prerequisite edges are copied; an edge between two topics
 * inside the source is re-pointed at the copies, an edge to a topic outside it
 * (e.g. a lower class) is kept as-is. IDs are pre-generated so the whole copy
 * is a handful of createMany calls in one transaction rather than one round
 * trip per row.
 */
export function cloneSyllabus(id: string, input: { academicYearId?: string }, actor: Actor) {
  return withCurriculumStorage(async () => {
    const source = await loadSyllabus(id);
    const academicYearId = input.academicYearId ?? source.academicYearId;
    if (input.academicYearId) {
      const year = await prisma.academicYear.findUnique({ where: { id: academicYearId }, select: { id: true } });
      if (!year) throw new CurriculumValidationError("Unknown academic year");
    }

    const chapters = await prisma.chapter.findMany({
      where: { syllabusId: id },
      orderBy: { order: "asc" },
      include: {
        topics: {
          include: {
            learningObjectives: true,
            misconceptions: true,
            prerequisites: { select: { prerequisiteTopicId: true } },
          },
        },
      },
    });

    const topicIdMap = new Map<string, string>();
    for (const chapter of chapters) for (const topic of chapter.topics) topicIdMap.set(topic.id, randomUUID());

    const key = { boardId: source.boardId, classLevel: source.classLevel, subjectId: source.subjectId, academicYearId };

    try {
      const clone = await prisma.$transaction(
        async (tx) => {
          const created = await tx.syllabus.create({
            data: {
              ...key,
              version: await nextVersionFor(tx, key),
              title: source.title,
              notes: source.notes,
              clonedFromId: source.id,
              createdById: actor.id,
            },
            include: syllabusHeaderInclude,
          });

          const chapterRows = chapters.map((c) => ({
            id: randomUUID(),
            source: c,
          }));
          if (chapterRows.length) {
            await tx.chapter.createMany({
              data: chapterRows.map(({ id: newId, source: c }) => ({
                id: newId,
                subjectId: c.subjectId,
                syllabusId: created.id,
                name: c.name,
                order: c.order,
                createdById: actor.id,
              })),
            });
          }

          const allTopics = chapterRows.flatMap(({ id: newChapterId, source: c }) => c.topics.map((t) => ({ newChapterId, t })));
          if (allTopics.length) {
            // Parents first so the self-FK on parentTopicId is satisfied within one statement order.
            const ordered = [...allTopics].sort((a, b) => Number(Boolean(a.t.parentTopicId)) - Number(Boolean(b.t.parentTopicId)));
            await tx.topic.createMany({
              data: ordered.map(({ newChapterId, t }) => ({
                id: topicIdMap.get(t.id)!,
                chapterId: newChapterId,
                parentTopicId: t.parentTopicId ? (topicIdMap.get(t.parentTopicId) ?? null) : null,
                conceptKey: t.conceptKey,
                name: t.name,
                order: t.order,
                createdById: actor.id,
              })),
            });

            const objectives = allTopics.flatMap(({ t }) =>
              t.learningObjectives.map((o) => ({
                topicId: topicIdMap.get(t.id)!,
                code: o.code,
                statement: o.statement,
                cognitiveLevel: o.cognitiveLevel,
                order: o.order,
              })),
            );
            if (objectives.length) await tx.learningObjective.createMany({ data: objectives });

            const misconceptions = allTopics.flatMap(({ t }) =>
              t.misconceptions.map((m) => ({ topicId: topicIdMap.get(t.id)!, code: m.code, description: m.description })),
            );
            if (misconceptions.length) await tx.misconception.createMany({ data: misconceptions });

            const edges = allTopics.flatMap(({ t }) =>
              t.prerequisites.map((p) => ({
                topicId: topicIdMap.get(t.id)!,
                prerequisiteTopicId: topicIdMap.get(p.prerequisiteTopicId) ?? p.prerequisiteTopicId,
              })),
            );
            if (edges.length) await tx.topicPrerequisite.createMany({ data: edges, skipDuplicates: true });
          }
          return created;
        },
        { timeout: 30_000 },
      );

      await recordAuditLog({
        actorId: actor.id,
        action: AUDIT_ACTIONS.SYLLABUS_CLONED,
        resourceType: "Syllabus",
        resourceId: clone.id,
        metadata: { from: source.id, label: syllabusLabel(clone), topics: topicIdMap.size },
      });
      return clone;
    } catch (error) {
      if (isUniqueViolation(error)) throw new CurriculumConflictError("Someone just created that version — refresh and try again.");
      throw error;
    }
  });
}

// ---------------------------------------------------------------------------
// Tree read
// ---------------------------------------------------------------------------

export type TopicNode = {
  id: string;
  name: string;
  order: number;
  parentTopicId: string | null;
  conceptKey: string | null;
  questionCount: number;
  objectives: { id: string; code: string; statement: string; cognitiveLevel: string | null; order: number }[];
  misconceptions: { id: string; code: string; description: string }[];
  prerequisites: { id: string; name: string; chapterName: string; syllabusLabel: string | null }[];
};

export function getSyllabusTree(id: string) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(id);
    const chapters = await prisma.chapter.findMany({
      where: { syllabusId: id },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { questions: true } },
        topics: {
          include: {
            _count: { select: { questions: true } },
            learningObjectives: { orderBy: [{ order: "asc" }, { code: "asc" }] },
            misconceptions: { orderBy: { code: "asc" } },
            prerequisites: {
              include: {
                prerequisiteTopic: {
                  select: {
                    id: true,
                    name: true,
                    chapter: { select: { name: true, syllabus: { include: syllabusHeaderInclude } } },
                  },
                },
              },
            },
          },
        },
      },
    });

    return {
      syllabus: { ...syllabus, label: syllabusLabel(syllabus) },
      chapters: chapters.map((c) => ({
        id: c.id,
        name: c.name,
        order: c.order,
        questionCount: c._count.questions,
        topics: nestTopics(
          c.topics.map(
            (t): TopicNode => ({
              id: t.id,
              name: t.name,
              order: t.order,
              parentTopicId: t.parentTopicId,
              conceptKey: t.conceptKey,
              questionCount: t._count.questions,
              objectives: t.learningObjectives.map((o) => ({
                id: o.id,
                code: o.code,
                statement: o.statement,
                cognitiveLevel: o.cognitiveLevel,
                order: o.order,
              })),
              misconceptions: t.misconceptions.map((m) => ({ id: m.id, code: m.code, description: m.description })),
              prerequisites: t.prerequisites.map((p) => ({
                id: p.prerequisiteTopic.id,
                name: p.prerequisiteTopic.name,
                chapterName: p.prerequisiteTopic.chapter.name,
                syllabusLabel: p.prerequisiteTopic.chapter.syllabus ? syllabusLabel(p.prerequisiteTopic.chapter.syllabus) : null,
              })),
            }),
          ),
        ),
      })),
    };
  });
}

/** Legacy (syllabus-less) chapters of the same subject an admin can adopt into this syllabus. */
export function listAdoptableLegacyChapters(syllabusId: string) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(syllabusId);
    return prisma.chapter.findMany({
      where: { subjectId: syllabus.subjectId, syllabusId: null },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, _count: { select: { topics: true, questions: true } } },
    });
  });
}

/** Topic search for the prerequisite picker — syllabus topics only (legacy topics have no class/board meaning). */
export function searchSyllabusTopics(query: { q: string; excludeSyllabusId?: string; boardId?: string; subjectId?: string }) {
  return withCurriculumStorage(async () => {
    const topics = await prisma.topic.findMany({
      where: {
        name: { contains: query.q, mode: "insensitive" },
        chapter: {
          syllabusId: query.excludeSyllabusId ? { not: null, notIn: [query.excludeSyllabusId] } : { not: null },
          syllabus: {
            status: { not: "ARCHIVED" },
            ...(query.boardId ? { boardId: query.boardId } : {}),
            ...(query.subjectId ? { subjectId: query.subjectId } : {}),
          },
        },
      },
      take: 25,
      orderBy: { name: "asc" },
      select: { id: true, name: true, chapter: { select: { name: true, syllabus: { include: syllabusHeaderInclude } } } },
    });
    return topics.map((t) => ({
      id: t.id,
      name: t.name,
      chapterName: t.chapter.name,
      syllabusLabel: t.chapter.syllabus ? syllabusLabel(t.chapter.syllabus) : null,
    }));
  });
}

// ---------------------------------------------------------------------------
// Tree edits — one entry point, one ownership + status check
// ---------------------------------------------------------------------------

async function chapterInSyllabus(chapterId: string, syllabusId: string) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter || chapter.syllabusId !== syllabusId) throw new CurriculumNotFoundError("Chapter not found in this syllabus");
  return chapter;
}

async function topicInSyllabus(topicId: string, syllabusId: string) {
  const topic = await prisma.topic.findUnique({ where: { id: topicId }, include: { chapter: { select: { syllabusId: true } } } });
  if (!topic || topic.chapter.syllabusId !== syllabusId) throw new CurriculumNotFoundError("Topic not found in this syllabus");
  return topic;
}

export function applySyllabusOp(syllabusId: string, op: SyllabusOp, actor: Actor) {
  return withCurriculumStorage(async () => {
    const syllabus = await loadSyllabus(syllabusId);
    const allowed = canApplyOp(syllabus.status, op.op);
    if (!allowed.ok) throw new CurriculumConflictError(allowed.reason);

    try {
      const result = await runOp(syllabus, op, actor);
      await recordAuditLog({
        actorId: actor.id,
        action: AUDIT_ACTIONS.SYLLABUS_EDITED,
        resourceType: "Syllabus",
        resourceId: syllabusId,
        metadata: { op: op.op, status: syllabus.status, ...result.audit },
      });
      return result.value;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new CurriculumConflictError("That name or code already exists here. Pick a different one.");
      }
      throw error;
    }
  });
}

type OpResult = { value: unknown; audit?: Record<string, unknown> };

async function runOp(syllabus: { id: string; subjectId: string }, op: SyllabusOp, actor: Actor): Promise<OpResult> {
  const syllabusId = syllabus.id;

  switch (op.op) {
    case "addChapter": {
      const count = await prisma.chapter.count({ where: { syllabusId } });
      const chapter = await prisma.chapter.create({
        data: { syllabusId, subjectId: syllabus.subjectId, name: op.name, order: count, createdById: actor.id },
      });
      return { value: chapter, audit: { chapterId: chapter.id, name: op.name } };
    }
    case "updateChapter": {
      await chapterInSyllabus(op.chapterId, syllabusId);
      const chapter = await prisma.chapter.update({ where: { id: op.chapterId }, data: { name: op.name } });
      return { value: chapter, audit: { chapterId: op.chapterId, name: op.name } };
    }
    case "deleteChapter": {
      const chapter = await chapterInSyllabus(op.chapterId, syllabusId);
      const topics = await prisma.topic.findMany({ where: { chapterId: chapter.id }, select: { id: true } });
      const dependents = await countDependents({ chapterIds: [chapter.id], topicIds: topics.map((t) => t.id) });
      if (dependents.total > 0) {
        throw new CurriculumConflictError(`"${chapter.name}" is used by ${describeDependents(dependents)} and can't be deleted.`);
      }
      await prisma.chapter.delete({ where: { id: chapter.id } });
      return { value: { deleted: true }, audit: { chapterId: chapter.id, name: chapter.name } };
    }
    case "moveChapter": {
      await chapterInSyllabus(op.chapterId, syllabusId);
      const siblings = await prisma.chapter.findMany({ where: { syllabusId }, select: { id: true, order: true } });
      const updates = reorderBySwap(siblings, op.chapterId, op.direction);
      if (updates.length) {
        await prisma.$transaction(updates.map((u) => prisma.chapter.update({ where: { id: u.id }, data: { order: u.order } })));
      }
      return { value: { moved: updates.length > 0 }, audit: { chapterId: op.chapterId, direction: op.direction } };
    }
    case "adoptLegacyChapters": {
      const legacy = await prisma.chapter.findMany({
        where: { id: { in: op.chapterIds }, syllabusId: null, subjectId: syllabus.subjectId },
        select: { id: true },
      });
      if (legacy.length !== op.chapterIds.length) {
        throw new CurriculumValidationError("Only unassigned chapters of this syllabus's subject can be adopted.");
      }
      const base = await prisma.chapter.count({ where: { syllabusId } });
      await prisma.$transaction(
        legacy.map((c, i) => prisma.chapter.update({ where: { id: c.id }, data: { syllabusId, order: base + i } })),
      );
      return { value: { adopted: legacy.length }, audit: { chapterIds: op.chapterIds } };
    }

    case "addTopic": {
      await chapterInSyllabus(op.chapterId, syllabusId);
      if (op.parentTopicId) {
        const parent = await topicInSyllabus(op.parentTopicId, syllabusId);
        if (parent.chapterId !== op.chapterId) throw new CurriculumValidationError("A subtopic must be in the same chapter as its parent.");
        if (parent.parentTopicId) throw new CurriculumValidationError("Subtopics can't have their own subtopics (one level only).");
      }
      const count = await prisma.topic.count({ where: { chapterId: op.chapterId, parentTopicId: op.parentTopicId ?? null } });
      const topic = await prisma.topic.create({
        data: {
          chapterId: op.chapterId,
          parentTopicId: op.parentTopicId ?? null,
          conceptKey: op.conceptKey ?? null,
          name: op.name,
          order: count,
          createdById: actor.id,
        },
      });
      return { value: topic, audit: { topicId: topic.id, name: op.name, parentTopicId: op.parentTopicId ?? null } };
    }
    case "updateTopic": {
      await topicInSyllabus(op.topicId, syllabusId);
      const topic = await prisma.topic.update({
        where: { id: op.topicId },
        data: {
          ...(op.name !== undefined ? { name: op.name } : {}),
          ...(op.conceptKey !== undefined ? { conceptKey: op.conceptKey } : {}),
        },
      });
      return { value: topic, audit: { topicId: op.topicId, name: op.name, conceptKey: op.conceptKey } };
    }
    case "deleteTopic": {
      const topic = await topicInSyllabus(op.topicId, syllabusId);
      const subtopics = await prisma.topic.findMany({ where: { parentTopicId: topic.id }, select: { id: true } });
      const dependents = await countDependents({ topicIds: [topic.id, ...subtopics.map((s) => s.id)] });
      if (dependents.total > 0) {
        throw new CurriculumConflictError(`"${topic.name}" is used by ${describeDependents(dependents)} and can't be deleted.`);
      }
      await prisma.topic.delete({ where: { id: topic.id } });
      return { value: { deleted: true }, audit: { topicId: topic.id, name: topic.name } };
    }
    case "moveTopic": {
      const topic = await topicInSyllabus(op.topicId, syllabusId);
      const siblings = await prisma.topic.findMany({
        where: { chapterId: topic.chapterId, parentTopicId: topic.parentTopicId },
        select: { id: true, order: true },
      });
      const updates = reorderBySwap(siblings, op.topicId, op.direction);
      if (updates.length) {
        await prisma.$transaction(updates.map((u) => prisma.topic.update({ where: { id: u.id }, data: { order: u.order } })));
      }
      return { value: { moved: updates.length > 0 }, audit: { topicId: op.topicId, direction: op.direction } };
    }

    case "addObjective": {
      await topicInSyllabus(op.topicId, syllabusId);
      const existing = await prisma.learningObjective.findMany({ where: { topicId: op.topicId }, select: { code: true } });
      const code = op.code?.trim() || nextSequentialCode("LO", existing.map((e) => e.code));
      const objective = await prisma.learningObjective.create({
        data: { topicId: op.topicId, code, statement: op.statement, cognitiveLevel: op.cognitiveLevel ?? null, order: existing.length },
      });
      return { value: objective, audit: { topicId: op.topicId, objectiveId: objective.id, code } };
    }
    case "updateObjective": {
      const objective = await prisma.learningObjective.findUnique({ where: { id: op.objectiveId }, select: { topicId: true } });
      if (!objective) throw new CurriculumNotFoundError("Objective not found");
      await topicInSyllabus(objective.topicId, syllabusId);
      const updated = await prisma.learningObjective.update({
        where: { id: op.objectiveId },
        data: {
          ...(op.statement !== undefined ? { statement: op.statement } : {}),
          ...(op.cognitiveLevel !== undefined ? { cognitiveLevel: op.cognitiveLevel } : {}),
        },
      });
      return { value: updated, audit: { objectiveId: op.objectiveId } };
    }
    case "deleteObjective": {
      const objective = await prisma.learningObjective.findUnique({ where: { id: op.objectiveId }, select: { topicId: true, code: true } });
      if (!objective) throw new CurriculumNotFoundError("Objective not found");
      await topicInSyllabus(objective.topicId, syllabusId);
      await prisma.learningObjective.delete({ where: { id: op.objectiveId } });
      return { value: { deleted: true }, audit: { objectiveId: op.objectiveId, code: objective.code } };
    }

    case "addMisconception": {
      await topicInSyllabus(op.topicId, syllabusId);
      const existing = await prisma.misconception.findMany({ where: { topicId: op.topicId }, select: { code: true } });
      const code = op.code?.trim() || nextSequentialCode("M", existing.map((e) => e.code));
      const misconception = await prisma.misconception.create({ data: { topicId: op.topicId, code, description: op.description } });
      return { value: misconception, audit: { topicId: op.topicId, misconceptionId: misconception.id, code } };
    }
    case "deleteMisconception": {
      const misconception = await prisma.misconception.findUnique({ where: { id: op.misconceptionId }, select: { topicId: true, code: true } });
      if (!misconception) throw new CurriculumNotFoundError("Misconception not found");
      await topicInSyllabus(misconception.topicId, syllabusId);
      await prisma.misconception.delete({ where: { id: op.misconceptionId } });
      return { value: { deleted: true }, audit: { misconceptionId: op.misconceptionId, code: misconception.code } };
    }

    case "addPrerequisite": {
      await topicInSyllabus(op.topicId, syllabusId);
      const prerequisite = await prisma.topic.findUnique({
        where: { id: op.prerequisiteTopicId },
        select: { id: true, chapter: { select: { syllabusId: true } } },
      });
      if (!prerequisite?.chapter.syllabusId) {
        throw new CurriculumValidationError("A prerequisite must be a topic from a board syllabus.");
      }
      const cycle = await wouldCreatePrerequisiteCycle(op.topicId, op.prerequisiteTopicId, (ids) =>
        prisma.topicPrerequisite.findMany({ where: { topicId: { in: ids } }, select: { topicId: true, prerequisiteTopicId: true } }),
      );
      if (cycle) {
        throw new CurriculumValidationError("That would make a loop — the chosen topic already depends (directly or indirectly) on this one.");
      }
      await prisma.topicPrerequisite.upsert({
        where: { topicId_prerequisiteTopicId: { topicId: op.topicId, prerequisiteTopicId: op.prerequisiteTopicId } },
        update: {},
        create: { topicId: op.topicId, prerequisiteTopicId: op.prerequisiteTopicId },
      });
      return { value: { added: true }, audit: { topicId: op.topicId, prerequisiteTopicId: op.prerequisiteTopicId } };
    }
    case "removePrerequisite": {
      await topicInSyllabus(op.topicId, syllabusId);
      await prisma.topicPrerequisite.deleteMany({ where: { topicId: op.topicId, prerequisiteTopicId: op.prerequisiteTopicId } });
      return { value: { removed: true }, audit: { topicId: op.topicId, prerequisiteTopicId: op.prerequisiteTopicId } };
    }
  }
}
