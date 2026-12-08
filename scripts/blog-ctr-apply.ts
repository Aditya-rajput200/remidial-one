// Dec-2026 CTR pass on blog SERP fields: sets seoTitle / seoDescription from
// docs/seo/blog-ctr/meta.json. The visible headline, slug, content and the
// "Updated" date (contentUpdatedAt) are not touched. Pre-change values are in
// docs/seo/blog-ctr/backup.json.
//
//   npx tsx --tsconfig tsconfig.json scripts/blog-ctr-apply.ts            (dry run)
//   npx tsx --tsconfig tsconfig.json scripts/blog-ctr-apply.ts --apply
//   npx tsx --tsconfig tsconfig.json scripts/blog-ctr-apply.ts --restore
import "dotenv/config";
import { readFileSync } from "node:fs";
import { prisma } from "@/lib/db/prisma";

type Meta = Record<string, { seoTitle?: string; seoDescription?: string }>;
type Backup = { slug: string; seoTitle: string | null; seoDescription: string | null }[];

async function main() {
  const apply = process.argv.includes("--apply");
  const restore = process.argv.includes("--restore");
  const meta = JSON.parse(readFileSync("docs/seo/blog-ctr/meta.json", "utf8")) as Meta;
  const backup = JSON.parse(readFileSync("docs/seo/blog-ctr/backup.json", "utf8")) as Backup;
  const known = new Set(backup.map((b) => b.slug));

  if (restore) {
    for (const b of backup.filter((b) => meta[b.slug])) {
      await prisma.blogPost.update({ where: { slug: b.slug }, data: { seoTitle: b.seoTitle, seoDescription: b.seoDescription } });
      console.log(`restored ${b.slug}`);
    }
    return;
  }

  let bad = 0;
  for (const [slug, m] of Object.entries(meta)) {
    const problems = [
      !known.has(slug) && "unknown slug",
      m.seoTitle && m.seoTitle.length > 60 && `title ${m.seoTitle.length}`,
      m.seoDescription && m.seoDescription.length > 160 && `description ${m.seoDescription.length}`,
      /free demo/i.test(`${m.seoTitle} ${m.seoDescription}`) && "free demo",
    ].filter(Boolean);
    if (problems.length) bad++;
    console.log(`${problems.length ? "✗" : "✓"} ${slug} ${problems.join(", ")}`);
  }
  if (bad) throw new Error(`${bad} rows fail checks; nothing written.`);
  if (!apply) return console.log("\nDry run OK. Pass --apply to write.");

  for (const [slug, m] of Object.entries(meta)) {
    await prisma.blogPost.update({
      where: { slug },
      data: { ...(m.seoTitle ? { seoTitle: m.seoTitle } : {}), ...(m.seoDescription ? { seoDescription: m.seoDescription } : {}) },
    });
  }
  console.log(`\nUpdated ${Object.keys(meta).length} posts.`);
}
main().finally(() => prisma.$disconnect());
