import "server-only";
import { prisma } from "@/lib/db/prisma";
import { resolveStudentScope } from "@/lib/curriculum/scope";
import { buildRecommendations, isWeak, type TopicRow } from "@/lib/mastery/recommend";
import { getProgressSummary } from "@/lib/gamification/award";

/**
 * Everything the student dashboard, syllabus explorer, parent Learning tab
 * and mentor student view need, in one read: per-topic mastery within the
 * student's *current* syllabus scope, strengths, topics needing support,
 * revisions due, recommendations, XP/streak, recent sets.
 */
export async function getLearningSummary(studentId: string, nowMs = Date.now()) {
  const scope = await resolveStudentScope(studentId);
  const [mastery, recent, progress, inProgress, teacherNotes] = await Promise.all([
    prisma.topicMastery.findMany({
      where: { studentId, topic: { chapter: { syllabusId: { in: scope.syllabusIds } } } },
      include: {
        topic: {
          select: {
            name: true,
            chapter: { select: { name: true, order: true, syllabus: { select: { subjectId: true, subject: { select: { name: true } } } } } },
          },
        },
      },
    }),
    prisma.studentAssessment.findMany({
      where: { studentId, status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] } },
      orderBy: { submittedAt: "desc" },
      take: 8,
      select: {
        id: true,
        submittedAt: true,
        assessment: { select: { id: true, title: true, kind: true, ownerStudentId: true } },
        result: { select: { percentage: true, status: true } },
      },
    }),
    getProgressSummary(studentId),
    prisma.studentAssessment.findFirst({
      where: { studentId, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      select: { id: true, assessment: { select: { title: true } } },
    }),
    prisma.recommendation.findMany({
      where: { studentId, source: "TEACHER" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, content: true, createdAt: true, author: { select: { name: true } } },
    }),
  ]);

  const rows: TopicRow[] = mastery
    .filter((m) => m.topic.chapter.syllabus)
    .map((m) => ({
      topicId: m.topicId,
      topicName: m.topic.name,
      chapterName: m.topic.chapter.name,
      subjectId: m.topic.chapter.syllabus!.subjectId,
      subjectName: m.topic.chapter.syllabus!.subject.name,
      level: m.level,
      score: Number(m.score),
      evidenceCount: m.evidenceCount,
      nextReviewAt: m.nextReviewAt?.getTime() ?? null,
      lastEvidenceAt: m.lastEvidenceAt?.getTime() ?? null,
    }));

  const subjects = scope.subjects.map((s) => ({ subjectId: s.subjectId, subjectName: s.subjectName, syllabusReady: Boolean(s.syllabusId) }));
  const strong = rows.filter((r) => r.level >= 3).sort((a, b) => b.level - a.level || b.score - a.score).slice(0, 5);
  const support = rows.filter(isWeak).sort((a, b) => a.score - b.score).slice(0, 5);
  const due = rows.filter((r) => r.nextReviewAt !== null && r.nextReviewAt <= nowMs);

  return {
    hasProfile: scope.hasProfile,
    stage: scope.stage,
    classLevel: scope.classLevel,
    subjects: subjects.map((s) => {
      const mine = rows.filter((r) => r.subjectId === s.subjectId);
      return {
        ...s,
        topicsAssessed: mine.length,
        averageLevel: mine.length ? Math.round((mine.reduce((n, r) => n + r.level, 0) / mine.length) * 10) / 10 : null,
      };
    }),
    topics: rows,
    strengths: strong,
    needsSupport: support,
    revisionDue: due,
    recommendations: buildRecommendations(rows, subjects, nowMs),
    progress,
    teacherNotes: teacherNotes.map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt, author: n.author?.name ?? "Teacher" })),
    continueAttempt: inProgress ? { attemptId: inProgress.id, title: inProgress.assessment.title } : null,
    recent: recent.map((r) => ({
      attemptId: r.id,
      assessmentId: r.assessment.id,
      title: r.assessment.title,
      kind: r.assessment.kind,
      selfGenerated: Boolean(r.assessment.ownerStudentId),
      submittedAt: r.submittedAt,
      percentage: r.result?.status === "PUBLISHED" ? Number(r.result.percentage) : null,
    })),
  };
}
