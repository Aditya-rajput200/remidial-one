// Applies the Dec-2026 keyword refresh to two live posts from
// docs/seo/blog-refresh/*.html (+ meta.json). The pre-refresh rows are saved in
// docs/seo/blog-refresh-backup/*.json; pass --restore to put those back.
//
//   npx tsx --tsconfig tsconfig.json scripts/refresh-commercial-posts.ts --apply
//   npx tsx --tsconfig tsconfig.json scripts/refresh-commercial-posts.ts --restore
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";

const SLUGS = ["online-tuition-fees-india", "my-child-is-weak-in-maths-what-should-i-do"];
const root = path.join(process.cwd(), "docs", "seo");

async function main() {
  const restore = process.argv.includes("--restore");
  const apply = process.argv.includes("--apply");
  if (!restore && !apply) throw new Error("Pass --apply or --restore.");
  const meta = JSON.parse(readFileSync(path.join(root, "blog-refresh", "meta.json"), "utf8")) as Record<
    string,
    { title?: string; seoTitle?: string; seoDescription?: string; excerpt?: string }
  >;

  for (const slug of SLUGS) {
    const backup = JSON.parse(readFileSync(path.join(root, "blog-refresh-backup", `${slug}.json`), "utf8"));
    if (restore) {
      await prisma.blogPost.update({
        where: { slug },
        data: {
          title: backup.title,
          excerpt: backup.excerpt,
          content: backup.content,
          seoTitle: backup.seoTitle,
          seoDescription: backup.seoDescription,
          contentUpdatedAt: backup.contentUpdatedAt ? new Date(backup.contentUpdatedAt) : null,
        },
      });
      console.log(`restored ${slug}`);
      continue;
    }
    const current = await prisma.blogPost.findUnique({ where: { slug }, select: { status: true, updatedAt: true } });
    if (!current) throw new Error(`${slug} not found`);
    if (current.updatedAt.toISOString() !== backup.updatedAt) {
      throw new Error(`${slug} was edited after the backup (${current.updatedAt.toISOString()}); re-run the backup first.`);
    }
    const content = sanitizeBlogHtml(readFileSync(path.join(root, "blog-refresh", `${slug}.html`), "utf8"));
    await prisma.blogPost.update({
      where: { slug },
      data: { ...meta[slug], content, contentUpdatedAt: new Date() },
    });
    console.log(`updated ${slug} (${current.status})`);
  }
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
