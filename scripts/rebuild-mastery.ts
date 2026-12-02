/**
 * Rebuilds MasteryEvidence + TopicMastery (and XP/badges) from every
 * published result. Idempotent — safe to re-run any time, e.g. right after
 * migration 20261203090000_mastery_and_learning to seed mastery from history,
 * or if an after-publish update ever failed.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/rebuild-mastery.ts [studentProfileId]
 *
 * (--conditions=react-server makes `server-only` resolve to its empty build,
 * as Next does on the server; without it the lib imports throw.)
 */
import "dotenv/config";
import { prisma } from "@/lib/db/prisma";
import { rebuildStudentMastery } from "@/lib/mastery/service";
import { awardForPublishedAttempt } from "@/lib/gamification/award";

async function main() {
  const only = process.argv[2];
  const students = only
    ? [{ studentId: only }]
    : await prisma.studentAssessment.findMany({ where: { result: { status: "PUBLISHED" } }, select: { studentId: true }, distinct: ["studentId"] });
  for (const { studentId } of students) {
    const changes = await rebuildStudentMastery(studentId);
    const attempts = await prisma.studentAssessment.findMany({ where: { studentId, result: { status: "PUBLISHED" } }, select: { id: true } });
    for (const a of attempts) await awardForPublishedAttempt(a.id, []);
    console.log(`${studentId}: ${changes.length} topic level change(s)`);
  }
  console.log(`Rebuilt ${students.length} student(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
