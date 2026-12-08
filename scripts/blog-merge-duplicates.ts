// Dec-2026: merges three duplicate-topic blog post pairs. The weaker post of
// each pair goes back to DRAFT (its text is kept) and its URL 301s to the
// keeper, via the same recordUrlChange the admin editor uses (no chains).
// Pair 1 also moves the keeper ("-2", the fuller 3.6k-word post) onto the
// clean URL, so "/blog/...-plan" now serves it and "...-plan-2" 301s there.
//
//   npx tsx --tsconfig tsconfig.json scripts/blog-merge-duplicates.ts            (dry run)
//   npx tsx --tsconfig tsconfig.json scripts/blog-merge-duplicates.ts --apply
//   npx tsx --tsconfig tsconfig.json scripts/blog-merge-duplicates.ts --restore
import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@/lib/db/prisma";
import { clearRedirectCache, recordUrlChange } from "@/lib/seo/urlRedirects";

const BACKUP = "docs/seo/blog-ctr/merge-backup.json";
const CLEAN = "last-60-days-class-10-board-exam-plan";
const MERGED = `${CLEAN}-merged`;
const PAIRS = [
  { drop: CLEAN, keep: `${CLEAN}-2`, moveKeepTo: CLEAN },
  { drop: "how-to-help-child-catch-up-missed-syllabus", keep: "how-to-help-child-catch-up-on-missed-syllabus" },
  { drop: "best-online-one-to-one-tuition-classes-for-cbse-icse-students-2", keep: "best-online-one-to-one-tuition-classes-for-cbse-icse-students" },
];
const NOTE = "Merged duplicate post (Dec 2026)";

type Row = { id: string; slug: string; status: string };

async function main() {
  const apply = process.argv.includes("--apply");
  const restore = process.argv.includes("--restore");

  if (restore) {
    const rows = JSON.parse(readFileSync(BACKUP, "utf8")) as Row[];
    // Free the clean slug first, then put every post back.
    for (const r of rows) await prisma.blogPost.update({ where: { id: r.id }, data: { slug: `${r.slug}-restoring` } });
    for (const r of rows) await prisma.blogPost.update({ where: { id: r.id }, data: { slug: r.slug, status: r.status as never } });
    await prisma.urlRedirect.deleteMany({ where: { note: NOTE } });
    clearRedirectCache();
    return console.log("Restored posts and removed the merge redirects.");
  }

  const slugs = PAIRS.flatMap((p) => [p.drop, p.keep]);
  const rows = await prisma.blogPost.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, status: true } });
  const missing = slugs.filter((s) => !rows.some((r) => r.slug === s && r.status === "PUBLISHED"));
  if (missing.length) throw new Error(`Not found or not published: ${missing.join(", ")}`);
  if (await prisma.blogPost.findUnique({ where: { slug: MERGED } })) throw new Error(`${MERGED} already exists`);

  for (const p of PAIRS) {
    const to = p.moveKeepTo ?? p.keep;
    console.log(`${p.drop} → DRAFT${p.moveKeepTo ? ` (slug ${MERGED})` : ""}; ${p.moveKeepTo ? `${p.keep} → slug ${to}; ` : ""}301 /blog/${p.moveKeepTo ? p.keep : p.drop} → /blog/${to}`);
  }
  if (!apply) return console.log("\nDry run OK. Pass --apply to write.");

  if (!existsSync(BACKUP)) writeFileSync(BACKUP, JSON.stringify(rows, null, 2));
  for (const p of PAIRS) {
    if (p.moveKeepTo) {
      await prisma.blogPost.update({ where: { slug: p.drop }, data: { status: "DRAFT", slug: MERGED } });
      await prisma.blogPost.update({ where: { slug: p.keep }, data: { slug: p.moveKeepTo } });
      await recordUrlChange(`/blog/${p.keep}`, `/blog/${p.moveKeepTo}`, null, NOTE);
    } else {
      await prisma.blogPost.update({ where: { slug: p.drop }, data: { status: "DRAFT" } });
      await recordUrlChange(`/blog/${p.drop}`, `/blog/${p.keep}`, null, NOTE);
    }
  }
  const redirects = await prisma.urlRedirect.findMany({ where: { note: NOTE }, select: { source: true, destination: true, statusCode: true } });
  console.log("\nApplied. Redirects:", redirects);
}
main().finally(() => prisma.$disconnect());
