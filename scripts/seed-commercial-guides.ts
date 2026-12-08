// Inserts the parent-guide articles from the Dec-2026 commercial keyword sheet
// (docs/seo/commercial-guides/*.html) into the blog as DRAFT posts, for an
// editor to review and publish from /admin/blog.
//
//   npx tsx --tsconfig tsconfig.json scripts/seed-commercial-guides.ts          # dry run
//   npx tsx --tsconfig tsconfig.json scripts/seed-commercial-guides.ts --apply  # write drafts
//
// Never overwrites: a slug that already exists (any status) is skipped.
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";

type Guide = { slug: string; title: string; seoTitle: string; seoDescription: string; excerpt: string; tags: string[] };

const CATEGORY = "Online Tuition";

const GUIDES: Guide[] = [
  {
    slug: "choose-online-tuition-class-10",
    title: "How to Choose the Best Online Tuition for Class 10: A Parent's Guide",
    seoTitle: "How to Choose the Best Online Tuition for Class 10",
    seoDescription: "Seven questions to compare any Class 10 online tuition: one-to-one vs batch, CBSE/ICSE fit, gap assessment, tutor continuity, fees and demo classes.",
    excerpt: "Every platform says it is the best. Here is how to compare Class 10 online tuition on what actually matters for your child.",
    tags: ["class 10", "online tuition", "cbse", "parents guide"],
  },
  {
    slug: "one-to-one-vs-group-tuition",
    title: "One-to-One Tuition vs Group Tuition: Which Is Better for Your Child?",
    seoTitle: "One-to-One vs Group Tuition: Which Is Better?",
    seoDescription: "An honest comparison of one-to-one and group tuition: pace, cost, feedback and which students each suits, with a table to help you decide.",
    excerpt: "Both formats work, for different students. The honest pros and cons of one-to-one and group tuition.",
    tags: ["one to one tuition", "group tuition", "parents guide"],
  },
  {
    slug: "signs-child-needs-personal-tutor",
    title: "Signs Your Child Needs a Personal Tutor (and What to Do Next)",
    seoTitle: "Signs Your Child Needs a Personal Tutor",
    seoDescription: "Marks dropping in one subject, good homework but poor tests, avoiding a subject: the signs a personal tutor could help, what they mean and what to do.",
    excerpt: "The signs in marks, behaviour and confidence that suggest a personal tutor could help, without labelling your child.",
    tags: ["personal tutor", "learning gaps", "parents guide"],
  },
  {
    slug: "choose-online-maths-tutor",
    title: "How to Find the Right Online Maths Tutor for Your Child",
    seoTitle: "How to Find the Right Online Maths Tutor",
    seoDescription: "What a good online maths tutor does, what to watch for in a demo class, warning signs, and practical checks on boards, fees and technology.",
    excerpt: "Maths is where the wrong tutor wastes the most time. What to look for, and what to watch in a demo class.",
    tags: ["maths tutor", "online maths tuition", "parents guide"],
  },
  {
    slug: "how-one-to-one-online-tuition-works",
    title: "What Is One-to-One Online Tuition and How Does It Work?",
    seoTitle: "What Is One-to-One Online Tuition? How It Works",
    seoDescription: "Step by step: enquiry, learning-gap assessment, tutor matching, demo class, schedule, and what happens in a typical one-to-one online session.",
    excerpt: "A walk-through of one-to-one online tuition, from the first enquiry to a normal week of sessions.",
    tags: ["one to one online tuition", "how it works"],
  },
  {
    slug: "online-tuition-checklist-for-parents",
    title: "Online Tuition Checklist for Parents: What to Check Before Enrolling",
    seoTitle: "Online Tuition Checklist for Parents Before Enrolling",
    seoDescription: "A printable checklist for parents: teaching format, tutor, plan, progress reporting, fees and terms, set-up, and a one-month review.",
    excerpt: "Use this checklist with any online tuition provider before you sign up.",
    tags: ["online tuition", "checklist", "parents guide"],
  },
  {
    slug: "online-tuition-vs-home-tuition",
    title: "Online Tuition vs Home Tuition for School Students: An Honest Comparison",
    seoTitle: "Online Tuition vs Home Tuition: Which Is Better?",
    seoDescription: "Online vs home tuition compared on tutor choice, travel, scheduling, tools, safety, screen time and cost, with tips to make online tuition work.",
    excerpt: "Neither is automatically better. The practical differences between online and home tuition for school students.",
    tags: ["online tuition", "home tuition", "comparison"],
  },
  {
    slug: "improve-class-10-maths-personal-tuition",
    title: "How to Improve Class 10 Maths with Personal Tuition",
    seoTitle: "How to Improve Class 10 Maths with Personal Tuition",
    seoDescription: "Where Class 10 maths marks are lost, how a one-to-one tutor fixes each problem, and a month-by-month plan from April to the board exam.",
    excerpt: "Where Class 10 maths marks really go, and a sensible plan for personal tuition across the year.",
    tags: ["class 10 maths", "maths tuition", "board exam"],
  },
  {
    slug: "questions-to-ask-online-tutor",
    title: "14 Questions Parents Should Ask Before Hiring an Online Tutor",
    seoTitle: "Questions to Ask Before Hiring an Online Tutor",
    seoDescription: "The questions to ask any online tutor about teaching, selection, progress, cost and demo classes, with what good and worrying answers sound like.",
    excerpt: "What to ask an online tutor before you hire them, and how to read the answers.",
    tags: ["online tutor", "parents guide", "hiring a tutor"],
  },
  {
    slug: "learning-gap-assessment-for-students",
    title: "How a Learning Gap Assessment Helps Students Improve",
    seoTitle: "How a Learning Gap Assessment Helps Students Improve",
    seoDescription: "What a learning gap assessment is, how it works, why test marks alone don't find gaps, and how the results turn into a tuition plan.",
    excerpt: "Why more teaching often doesn't help, and how finding the exact gap does.",
    tags: ["learning gap assessment", "learning gaps"],
  },
];

async function main() {
  const apply = process.argv.includes("--apply");
  const dir = path.join(process.cwd(), "docs", "seo", "commercial-guides");

  // Same author as the existing editorial posts (the super-admin account).
  const author =
    (await prisma.user.findFirst({ where: { role: "SUPER_ADMIN", blogPostsAuthored: { some: {} } }, select: { id: true, name: true } })) ??
    (await prisma.user.findFirst({ where: { role: "SUPER_ADMIN" }, select: { id: true, name: true } }));
  if (!author) throw new Error("No SUPER_ADMIN user to attribute drafts to.");

  const existing = new Set((await prisma.blogPost.findMany({ where: { slug: { in: GUIDES.map((g) => g.slug) } }, select: { slug: true } })).map((p) => p.slug));

  for (const g of GUIDES) {
    if (existing.has(g.slug)) {
      console.log(`skip   ${g.slug} (already exists)`);
      continue;
    }
    const content = sanitizeBlogHtml(readFileSync(path.join(dir, `${g.slug}.html`), "utf8"));
    const words = content.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    if (!apply) {
      console.log(`would  ${g.slug} (${words} words, author ${author.name})`);
      continue;
    }
    await prisma.blogPost.create({
      data: {
        slug: g.slug,
        title: g.title,
        excerpt: g.excerpt,
        content,
        category: CATEGORY,
        tags: g.tags,
        status: "DRAFT",
        seoTitle: g.seoTitle,
        seoDescription: g.seoDescription,
        authorId: author.id,
      },
    });
    console.log(`draft  ${g.slug} (${words} words)`);
  }
  if (!apply) console.log("\nDry run. Re-run with --apply to insert these as DRAFT posts.");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
