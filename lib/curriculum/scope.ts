import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { withCurriculumStorage } from "@/lib/curriculum/errors";
import { stageForClass, type LearningStage } from "@/lib/curriculum/stage";

/**
 * The single answer to "which syllabus content may this student be tested
 * on?" (product rule 1: never select outside the student's syllabus). Every
 * question-selection path added in later phases must start from
 * resolveStudentScope() + scopeTopicWhere() — never from a subject id alone.
 *
 * Scope is resolved to the *currently ACTIVE* syllabus for the student's
 * board/class/year and each chosen subject, so publishing a new syllabus
 * version moves every student over without touching their profile.
 */

export type ScopeSubject = {
  subjectId: string;
  subjectName: string;
  /** Null when no ACTIVE syllabus exists yet for this board/class/subject/year. */
  syllabusId: string | null;
  syllabusVersion: number | null;
};

export type StudentScope = {
  studentId: string;
  hasProfile: boolean;
  classLevel: number | null;
  stage: LearningStage | null;
  boardId: string | null;
  academicYearId: string | null;
  subjects: ScopeSubject[];
  /** Convenience: the non-null syllabus ids of `subjects`. Empty ⇒ nothing is in scope. */
  syllabusIds: string[];
};

/** Pure: pairs each chosen subject with its ACTIVE syllabus (if any). Exported for tests. */
export function matchSubjectsToSyllabi(
  subjects: { id: string; name: string }[],
  activeSyllabi: { id: string; subjectId: string; version: number }[],
): ScopeSubject[] {
  const bySubject = new Map<string, { id: string; version: number }>();
  for (const s of activeSyllabi) {
    // Defensive: if two ACTIVE rows ever slipped past the index, the newest version wins.
    const current = bySubject.get(s.subjectId);
    if (!current || s.version > current.version) bySubject.set(s.subjectId, { id: s.id, version: s.version });
  }
  return subjects
    .map((subject) => {
      const syllabus = bySubject.get(subject.id);
      return {
        subjectId: subject.id,
        subjectName: subject.name,
        syllabusId: syllabus?.id ?? null,
        syllabusVersion: syllabus?.version ?? null,
      };
    })
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
}

export function emptyScope(studentId: string): StudentScope {
  return {
    studentId,
    hasProfile: false,
    classLevel: null,
    stage: null,
    boardId: null,
    academicYearId: null,
    subjects: [],
    syllabusIds: [],
  };
}

export function resolveStudentScope(studentId: string): Promise<StudentScope> {
  return withCurriculumStorage(async () => {
    const profile = await prisma.studentAcademicProfile.findUnique({
      where: { studentId },
      include: { subjects: { include: { subject: { select: { id: true, name: true } } } } },
    });
    if (!profile) return emptyScope(studentId);

    const subjectIds = profile.subjects.map((s) => s.subjectId);
    const activeSyllabi = subjectIds.length
      ? await prisma.syllabus.findMany({
          where: {
            status: "ACTIVE",
            boardId: profile.boardId,
            classLevel: profile.classLevel,
            academicYearId: profile.academicYearId,
            subjectId: { in: subjectIds },
          },
          select: { id: true, subjectId: true, version: true },
        })
      : [];

    const subjects = matchSubjectsToSyllabi(
      profile.subjects.map((s) => s.subject),
      activeSyllabi,
    );

    return {
      studentId,
      hasProfile: true,
      classLevel: profile.classLevel,
      stage: stageForClass(profile.classLevel),
      boardId: profile.boardId,
      academicYearId: profile.academicYearId,
      subjects,
      syllabusIds: subjects.flatMap((s) => (s.syllabusId ? [s.syllabusId] : [])),
    };
  });
}

/**
 * Prisma filter restricting topics to the student's scope. An empty scope
 * matches nothing (`in: []`), never everything — failing closed is the point.
 */
export function scopeTopicWhere(scope: Pick<StudentScope, "syllabusIds">): Prisma.TopicWhereInput {
  return { chapter: { syllabusId: { in: scope.syllabusIds } } };
}
