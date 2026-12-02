/**
 * One-off after migration 20261202150000_question_versioning: fills
 * QuestionVersion.contentHash for the backfilled v1 rows (SQL can't run the
 * app's normalization). Idempotent — only touches rows where it's NULL.
 *
 *   npx tsx --tsconfig tsconfig.json scripts/backfill-question-hashes.ts
 */
import "dotenv/config";
import { prisma } from "@/lib/db/prisma";
import { questionContentHash } from "@/lib/questionbank/hash";

async function main() {
  let updated = 0;
  for (;;) {
    const batch = await prisma.questionVersion.findMany({
      where: { contentHash: null },
      select: { id: true, type: true, text: true, content: true },
      take: 200,
    });
    if (!batch.length) break;
    for (const v of batch) {
      await prisma.questionVersion.update({ where: { id: v.id }, data: { contentHash: questionContentHash(v) } });
      updated += 1;
    }
  }
  console.log(`Hashed ${updated} question version(s).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
