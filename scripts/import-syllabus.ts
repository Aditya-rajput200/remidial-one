/**
 * Import syllabus JSON/CSV files (lib/curriculum/syllabusFile.ts format) —
 * the same code path as Admin → Curriculum → Syllabus library → Import.
 * Dry run by default; --commit writes everything as DRAFTs (never touches a
 * published syllabus). Missing core subjects (Science, Hindi, EVS…) are
 * created.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/import-syllabus.ts <file-or-dir> [--commit] [--as admin@email]
 *
 * --as defaults to SEED_SUPER_ADMIN_EMAIL (the account recorded as creator).
 */
import "dotenv/config";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { parseCsv } from "@/lib/questionbank/csv";
import { syllabusCsvToFiles } from "@/lib/curriculum/syllabusFile";
import { importSyllabi } from "@/lib/curriculum/syllabusImport";

async function main() {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith("--"));
  const commit = args.includes("--commit");
  const asIndex = args.indexOf("--as");
  const email = (asIndex >= 0 ? args[asIndex + 1] : process.env.SEED_SUPER_ADMIN_EMAIL ?? "superadmin@remedial.one").toLowerCase();
  if (!target) throw new Error("Usage: import-syllabus.ts <file-or-dir> [--commit] [--as email]");

  const actor = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!actor) throw new Error(`No user with email ${email} (use --as).`);

  const paths = statSync(target).isDirectory()
    ? readdirSync(target).filter((f) => /\.(json|csv)$/i.test(f)).sort().map((f) => path.join(target, f))
    : [target];

  const files: unknown[] = [];
  for (const p of paths) {
    const text = readFileSync(p, "utf8");
    if (p.toLowerCase().endsWith(".csv")) {
      const { files: fromCsv, errors } = syllabusCsvToFiles(parseCsv(text));
      if (errors.length) throw new Error(`${p}: ${errors.join("; ")}`);
      files.push(...fromCsv);
    } else {
      files.push(JSON.parse(text));
    }
  }

  const report = await importSyllabi(files, actor, { commit, createSubjects: true });
  for (const p of report.planned) {
    const what = p.action === "ERROR" ? `ERROR: ${p.error}` : p.action;
    console.log(
      `${p.board} ${p.academicYear}  Class ${String(p.classLevel).padStart(2)}  ${p.subject.padEnd(16)} ${what.padEnd(14)} ${p.chapters} ch / ${p.topics} topics${p.createsSubject ? "  (new subject)" : ""}`,
    );
  }
  for (const e of report.errors) console.error(`ERROR ${e}`);
  if (report.warnings.length) console.log(`${report.warnings.length} note(s), e.g.: ${report.warnings.slice(0, 3).join(" | ")}`);
  console.log(report.committed ? `Imported ${report.planned.length} syllabi as drafts.` : commit ? "Nothing imported (fix the errors above)." : "Dry run only — add --commit to import.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
