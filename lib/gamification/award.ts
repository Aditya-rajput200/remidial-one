import "server-only";
import { prisma } from "@/lib/db/prisma";
import { dayKey } from "@/lib/mastery/compute";
import type { LevelChange } from "@/lib/mastery/service";
import { DAILY_GOAL_ITEMS, XP, currentStreak, earnedBadges, setQualifies } from "@/lib/gamification/rules";

/**
 * Idempotent awards after a result is published: every grant has a unique
 * sourceKey, inserted with skipDuplicates — replays (re-publish, rebuilds)
 * never double-count.
 */
export async function awardForPublishedAttempt(studentAssessmentId: string, levelChanges: LevelChange[]) {
  const attempt = await prisma.studentAssessment.findUnique({
    where: { id: studentAssessmentId },
    select: {
      id: true,
      studentId: true,
      submittedAt: true,
      timeSpentSeconds: true,
      questionAttempts: {
        select: { id: true, questionVersionId: true, questionId: true, marksObtained: true, answer: { select: { id: true } }, moduleQuestion: { select: { marks: true } } },
      },
    },
  });
  if (!attempt) return;
  const { studentId } = attempt;
  const when = attempt.submittedAt ?? new Date();
  const answered = attempt.questionAttempts.filter((qa) => qa.answer);

  const grants: { studentId: string; amount: number; reason: string; sourceKey: string; createdAt: Date }[] = [];
  for (const qa of answered) {
    const max = Number(qa.moduleQuestion.marks);
    if (qa.marksObtained !== null && max > 0 && Number(qa.marksObtained) / max >= 0.8) {
      grants.push({
        studentId,
        amount: XP.FIRST_CORRECT,
        reason: "Correct answer",
        sourceKey: `correct:${studentId}:${qa.questionVersionId ?? qa.questionId}`,
        createdAt: when,
      });
    }
  }
  if (setQualifies(answered.length, attempt.timeSpentSeconds)) {
    grants.push({ studentId, amount: XP.SET_COMPLETED, reason: "Finished a set", sourceKey: `set:${attempt.id}`, createdAt: when });
  }
  for (const change of levelChanges.filter((c) => c.to > c.from)) {
    for (let level = change.from + 1; level <= change.to; level += 1) {
      grants.push({ studentId, amount: XP.LEVEL_UP, reason: `Reached level ${level}`, sourceKey: `level:${studentId}:${change.topicId}:${level}`, createdAt: when });
    }
  }

  const today = dayKey(when.getTime());
  // Start of the current study day (IST), the same day boundary streaks use.
  const sinceDay = new Date(today * 86_400_000 - 330 * 60_000);
  const answeredToday = await prisma.studentAnswer.count({
    where: { questionAttempt: { studentAssessment: { studentId } }, updatedAt: { gte: sinceDay } },
  });
  if (answeredToday >= DAILY_GOAL_ITEMS) {
    grants.push({ studentId, amount: XP.DAILY_GOAL, reason: "Daily goal", sourceKey: `daily:${studentId}:${today}`, createdAt: when });
  }

  if (grants.length) await prisma.xpLedger.createMany({ data: grants, skipDuplicates: true });
  await refreshBadges(studentId);
}

export async function refreshBadges(studentId: string) {
  const [ledger, maxLevel, sets] = await Promise.all([
    prisma.xpLedger.findMany({ where: { studentId }, select: { sourceKey: true, createdAt: true } }),
    prisma.topicMastery.aggregate({ where: { studentId }, _max: { level: true } }),
    prisma.studentAssessment.count({ where: { studentId, status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] } } }),
  ]);
  const today = dayKey(Date.now());
  const codes = earnedBadges({
    setsCompleted: sets,
    streak: currentStreak(ledger.map((l) => dayKey(l.createdAt.getTime())), today),
    levelUps: ledger.filter((l) => l.sourceKey.startsWith("level:")).length,
    maxTopicLevel: maxLevel._max.level ?? 1,
    correctAwards: ledger.filter((l) => l.sourceKey.startsWith("correct:")).length,
  });
  if (codes.length) {
    await prisma.studentBadge.createMany({ data: codes.map((badgeCode) => ({ studentId, badgeCode })), skipDuplicates: true });
  }
}

export async function getProgressSummary(studentId: string) {
  const [ledger, badges] = await Promise.all([
    prisma.xpLedger.findMany({ where: { studentId }, select: { amount: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 5000 }),
    prisma.studentBadge.findMany({ where: { studentId }, orderBy: { awardedAt: "desc" } }),
  ]);
  const today = dayKey(Date.now());
  const activeDays = ledger.map((l) => dayKey(l.createdAt.getTime()));
  return {
    xp: ledger.reduce((s, l) => s + l.amount, 0),
    streak: currentStreak(activeDays, today),
    activeDaysLast14: new Set(activeDays.filter((d) => d > today - 14)).size,
    badges: badges.map((b) => ({ code: b.badgeCode, awardedAt: b.awardedAt })),
  };
}
