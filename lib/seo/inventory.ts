// Central SEO page inventory: every indexable-candidate marketing URL with its
// family, keyword/intent mapping, honest lastmod, quality signals and gate
// verdict. Built FROM the existing content registries (never a second copy of
// the content), so adding a page to a registry automatically puts it through
// the gate, into the right sitemap, and into the audit.
//
// Consumers: app/sitemap.xml + app/sitemaps/[file] (only indexable URLs),
// generateMetadata via robotsFor(), scripts/seo-audit.ts, and the tests in
// lib/seo/__tests__/inventory.test.ts.
//
// Blog posts are DB-backed and listed by the blog sitemap directly; they are
// hand-written editorial pages, so they are not gated here.

import { ctrCopy, fillCtr } from "@/lib/seo/ctr";
import { servicePages, coreServicePage, type ServicePage } from "@/lib/content/onlineTuition";
import { getDepth, depthText, depthCharts, cityDepth } from "@/lib/content/depth";
import { remedialDepth } from "@/lib/content/depth/remedial";
import { cityPages, type CityPage } from "@/lib/content/cities";
import { learnSubjects, concepts, type Concept } from "@/lib/content/learn";
import { skillPages } from "@/lib/content/skillPages";
import { classBands } from "@/lib/content/classes";
import { isRedirectedPath } from "@/lib/seo/redirects";
import {
  evaluateGate,
  countWords,
  type Enforcement,
  type GateVerdict,
  type PageFamily,
  type QualitySignals,
  type SectionKey,
} from "@/lib/seo/quality";

export type { PageFamily } from "@/lib/seo/quality";

export type SearchIntent = "informational" | "commercial" | "transactional" | "navigational";
export type Priority = "P1" | "P2" | "P3" | "-";
export type Conversion = "student-lead" | "mentor-application" | "none";
/** Which split sitemap a URL is listed in (/sitemaps/{group}.xml). */
export type SitemapGroup = "pages" | "tuition" | "learn" | "skills" | "mentors" | "jobs";

export type InventoryPage = {
  path: string;
  family: PageFamily;
  sitemap: SitemapGroup;
  title: string;
  description: string;
  primaryKeyword?: string;
  intent: SearchIntent;
  priority: Priority;
  conversion: Conversion;
  /** Date of the last real content change (YYYY-MM-DD) — the sitemap lastmod. */
  lastModified: string;
  enforcement: Enforcement;
  signals?: QualitySignals;
  /** Relative crawl hint for the sitemap. */
  sitemapPriority: number;
};

export type GatedPage = InventoryPage & { verdict: GateVerdict };

// No mentor profile is publishable yet (2026-11-27: 4 ACTIVE accounts, none
// with a bio, qualifications or subjects filled in, two are QA/test accounts).
// When the verified mentor directory ships, replace this with a DB count per
// subject/class so tuition pages pick up the "real-mentor" signal.
const PUBLISHABLE_MENTOR_COUNT = 0;
// Hourly fees by class are published from /admin/plans (LearningPlan) on every
// tuition page via components/content/PricingSection.tsx (2026-12-08).
const HAS_FEE_DATA = true;

// Last content change per source, from git history (2026-11-27 = this change,
// which added the inline lead form + rewritten heroes to these pages).
export const PAGE_LASTMOD = {
  tuition: "2026-12-08",
  cities: "2026-12-08",
  remedial: "2026-12-08",
  learn: "2026-09-03",
  skills: "2026-09-03",
  classes: "2026-08-29",
} as const;
const LASTMOD = PAGE_LASTMOD;

// The remedial page's own sign/process/comparison copy lives in its page file;
// the deep content (answer, cycle, comparison, by-subject map, guide, FAQs) is
// counted from lib/content/depth/remedial.ts. Hand-tallied page copy: ~420 words.
const REMEDIAL_PAGE_COPY_WORDS = 420;
function remedialSignals(): QualitySignals {
  const d = remedialDepth;
  return {
    words:
      REMEDIAL_PAGE_COPY_WORDS +
      countWords(
        d.answer.question, d.answer.answer, d.cycle.title, d.cycle.caption, d.cycle.steps.flatMap((x) => [x.title, x.description]),
        d.comparison.rows.flatMap((r) => [r.label, ...r.cells]), d.bySubject.intro, d.bySubject.items.flatMap((i) => [i.subject, i.gap]),
        d.catchUp.paragraphs, d.faqs.flatMap((f) => [f.question, f.answer]), d.priorities.intro,
      ),
    // data-table = the official CBSE weightage charts in "Where catch-up time earns the most marks".
    sections: ["process", "comparison", "learning-gaps", "faqs", "data-table"],
    internalLinks: d.related.length + d.bySubject.items.length + 3,
    leadForm: true,
    feeRange: HAS_FEE_DATA,
    realMentors: PUBLISHABLE_MENTOR_COUNT,
  };
}

// --- Hand-written static pages ------------------------------------------------
// Titles here mirror each page's own buildMetadata() call; they're used only for
// the duplicate-title check, so keep them in sync when a page title changes.
const STATIC_PAGES: InventoryPage[] = [
  page("/", "home", "pages", "Remedial One — One Student. One Mentor. One Learning Journey.", "Remedial One is a global 1-to-1 personalized learning platform that identifies learning gaps through assessment and connects students with qualified mentors.", "2026-09-06", 1.0, { intent: "navigational", conversion: "student-lead" }),
  page("/remedial-classes", "remedial", "tuition", "Remedial Classes", "Assessment-led remedial classes: a learning gap assessment, then a 1-to-1 mentor teaching the exact concepts a student missed.", LASTMOD.remedial, 0.9, { intent: "commercial", priority: "P1", conversion: "student-lead", primaryKeyword: "remedial classes", signals: remedialSignals() }),
  page("/one-to-one-tuition", "static", "pages", "1-to-1 Tuition — Subjects, Skills, How It Works & Resources", "The core 1-to-1 tuition service: subjects, skills, and the flow from assessment to booking a mentor.", "2026-09-06", 0.8, { intent: "commercial", conversion: "student-lead", primaryKeyword: "one to one tuition" }),
  page("/personalized-learning", "static", "pages", "Personalized Learning for Students — One Student, One Mentor", "What personalized learning means at Remedial One: pace, goals and assessed learning gaps shaping every session.", "2026-08-30", 0.8, { intent: "informational", primaryKeyword: "personalized learning" }),
  page("/learning-gap-assessment", "tool", "pages", "Learning Gap Assessment", "How the topic-level learning gap assessment works, what it measures, and how mentors use it to build a plan.", "2026-08-30", 0.9, { intent: "commercial", priority: "P1", conversion: "student-lead", primaryKeyword: "learning gap assessment" }),
  page("/book-counselling", "static", "pages", "Book Free Counselling", "Book a free counselling call to choose the right subject, class and mentor.", "2026-09-03", 0.8, { intent: "transactional", conversion: "student-lead" }),
  page("/mentors", "static", "mentors", "Find a Mentor", "Browse mentors for personalized 1-to-1 learning on Remedial One.", "2026-08-29", 0.6, { intent: "navigational" }),
  page("/become-a-mentor", "mentor-acquisition", "mentors", "Become a Mentor", "Apply to teach 1-to-1 on Remedial One.", "2026-09-06", 0.7, { intent: "transactional", priority: "P1", conversion: "mentor-application", primaryKeyword: "become an online tutor" }),
  page("/classes", "static", "pages", "Classes", "Learning organized by class band, from foundation years through board-exam preparation.", LASTMOD.classes, 0.6, { intent: "navigational" }),
  page("/skills", "skills", "skills", "Skills Beyond Academics", "1-to-1 skills mentoring beyond the classroom.", LASTMOD.skills, 0.6, { intent: "navigational" }),
  page("/learn", "learn-hub", "learn", "Learn", "A free library of answer-first explainers for concepts students search for.", LASTMOD.learn, 0.8, { intent: "informational" }),
  page("/about", "static", "pages", "About", "Remedial One's belief that learning should be built around one student.", "2026-08-30", 0.5, { intent: "navigational" }),
  page("/faq", "static", "pages", "FAQ", "Answers to common questions about mentors, sessions and assessments.", "2026-09-06", 0.5, { intent: "informational" }),
  page("/knowledge", "static", "pages", "Knowledge", "Guides on learning gaps and personalized education.", "2026-08-29", 0.4, { intent: "informational" }),
  page("/blog", "blog", "pages", "Blog", "Articles on remedial learning, closing learning gaps and personalized 1-to-1 education.", "2026-11-27", 0.6, { intent: "informational" }),
  page("/contact", "static", "pages", "Contact", "Contact Remedial One.", "2026-08-30", 0.4, { intent: "navigational" }),
];

// --- Tuition family -------------------------------------------------------------
const TUITION_INDEX: InventoryPage[] = [
  page("/online-tuition", "tuition-core", "tuition", coreServicePage.title, coreServicePage.metaDescription, LASTMOD.tuition, 0.9, {
    intent: "commercial",
    priority: "P3",
    conversion: "student-lead",
    primaryKeyword: coreServicePage.primaryKeyword,
  }),
  page("/online-tuition/all-classes-and-subjects", "tuition-index", "tuition", "Online Tuition for Every Class, Subject, Board and City", "Every Remedial One online tuition page in one place — by class, subject, board and city. 1-to-1, assessment-led tuition for Classes 3–12.", LASTMOD.tuition, 0.7, { intent: "navigational" }),
];

const SERVICE_FAMILY: Record<ServicePage["kind"], PageFamily> = {
  core: "tuition-core",
  subject: "tuition-subject",
  grade: "tuition-class",
  board: "tuition-board",
};

function serviceSignals(p: ServicePage): QualitySignals {
  const depth = getDepth(p.slug);
  const sections: SectionKey[] = [];
  if (p.faqs.length + (depth?.faqs.length ?? 0) >= 3) sections.push("faqs");
  if (depth) {
    // Syllabus counts only when it's real data: CBSE charts with chapter
    // lists, or explicit topic areas for classes/boards without a CBSE table.
    if (depthCharts(depth).length > 0 || depth.syllabus.areas?.length) sections.push("syllabus");
    if (depthCharts(depth).length > 0) sections.push("data-table");
    sections.push("learning-gaps", "process");
    if (depth.examFacts) sections.push("exam-facts");
    if (depth.comparison) sections.push("comparison");
  }
  return {
    words: countWords(p.intro, p.usp, p.covers, p.whyOneToOne, p.faqs.flatMap((f) => [f.question, f.answer]), depth ? depthText(depth) : []),
    sections,
    internalLinks: (p.related?.length ?? 0) + (p.learnSubjects?.length ?? 0) + (depth?.keywords.related.length ?? 0),
    leadForm: true,
    feeRange: HAS_FEE_DATA,
    realMentors: PUBLISHABLE_MENTOR_COUNT,
  };
}

const SERVICE_PAGES: InventoryPage[] = servicePages.map((p) =>
  page(`/online-tuition/${p.slug}`, SERVICE_FAMILY[p.kind], "tuition", p.title, p.metaDescription, LASTMOD.tuition, 0.8, {
    intent: "commercial",
    priority: "P2",
    conversion: "student-lead",
    primaryKeyword: p.primaryKeyword,
    signals: serviceSignals(p),
  }),
);

function citySignals(c: CityPage): QualitySignals {
  const local = cityDepth[c.slug];
  return {
    words: countWords(
      // Only what the template renders: the generic whyChoose / cost / howToChoose
      // copy and the first two generic FAQs are not shown on pages with local data.
      c.intro, c.usp,
      c.areas.flatMap((a) => [a.zone, ...a.places]),
      c.comparison.flatMap((r) => [r.label, r.home, r.online]),
      c.classBands.flatMap((b) => [b.title, b.classes, b.detail]),
      (local ? c.faqs.slice(2) : c.faqs).flatMap((f) => [f.question, f.answer]),
      local
        ? [
            local.answer.question, local.answer.answer,
            ...local.facts.flatMap((f) => [f.label, f.value]),
            ...local.examPath,
            local.localGaps.heading, local.localGaps.intro, ...local.localGaps.items.flatMap((g) => [g.title, g.detail]),
            local.guide.heading, ...local.guide.paragraphs,
            ...local.faqs.flatMap((f) => [f.question, f.answer]),
          ]
        : [],
    ),
    // "local-facts" only when the city has verified local education data
    // (state board, exam names, language rule, entrance exams), not a
    // locality list or a swapped city name.
    sections: ["faqs", ...(local ? (["local-facts", "exam-facts", "learning-gaps", "comparison", "process"] as SectionKey[]) : (["comparison", "process"] as SectionKey[]))],
    internalLinks: 8 + 8 + 5 + 4 + (local?.keywords.related.length ?? 0), // subject + class + board grids + related links
    leadForm: true,
    feeRange: HAS_FEE_DATA,
    realMentors: PUBLISHABLE_MENTOR_COUNT,
  };
}

const CITY_PAGES: InventoryPage[] = cityPages.map((c) =>
  page(`/online-tuition/${c.slug}`, "tuition-city", "tuition", c.title, c.metaDescription, LASTMOD.cities, 0.7, {
    intent: "commercial",
    priority: "P2",
    conversion: "student-lead",
    primaryKeyword: c.primaryKeyword,
    signals: citySignals(c),
  }),
);

// --- Learn family -----------------------------------------------------------------
function conceptSignals(c: Concept): QualitySignals {
  const sections: SectionKey[] = [];
  if (c.table) sections.push("data-table");
  if (c.workedExamples?.length) sections.push("worked-examples");
  if (c.faqs.length >= 2) sections.push("faqs");
  if (c.howToSteps?.length) sections.push("process");
  return {
    words: countWords(
      c.answer,
      c.sections?.flatMap((s) => [s.heading, ...s.body]),
      c.workedExamples?.flatMap((w) => [w.prompt, ...w.steps]),
      c.faqs.flatMap((f) => [f.question, f.answer]),
      c.howToSteps,
      // Table cells are the core content of reference pages (squares, primes),
      // so they count — a short answer + a complete table is not thin.
      c.table?.rows.flat().map(String),
    ),
    sections,
    internalLinks: (c.related?.length ?? 0) + 2, // + subject hub + CTA service page
    leadForm: false,
    feeRange: false,
    realMentors: 0,
  };
}

const LEARN_PAGES: InventoryPage[] = [
  ...learnSubjects.map((s) =>
    page(`/learn/${s.slug}`, "learn-subject", "learn", s.heading, s.description, LASTMOD.learn, 0.6, { intent: "informational" }),
  ),
  ...concepts.map((c) =>
    page(`/learn/${c.subjectSlug}/${c.slug}`, "learn-concept", "learn", c.metaTitle, c.metaDescription, LASTMOD.learn, 0.6, {
      intent: "informational",
      priority: "P1",
      primaryKeyword: c.primaryKeyword,
      signals: conceptSignals(c),
    }),
  ),
];

// --- Skills + class bands (hand-written registries, ungated families) -------------
const SKILL_PAGES: InventoryPage[] = skillPages.map((s) =>
  page(`/skills/${s.slug}`, "skills", "skills", s.title, s.metaDescription, LASTMOD.skills, 0.5, {
    intent: "commercial",
    priority: "P3",
    conversion: "student-lead",
    primaryKeyword: s.primaryKeyword,
  }),
);

const CLASS_BAND_PAGES: InventoryPage[] = classBands.map((b) =>
  page(`/classes/${b.slug}`, "static", "pages", `${b.name} — ${b.tagline}`, b.description, LASTMOD.classes, 0.5, { intent: "commercial" }),
);

// --- Assembly ---------------------------------------------------------------------
function page(
  path: string,
  family: PageFamily,
  sitemap: SitemapGroup,
  title: string,
  description: string,
  lastModified: string,
  sitemapPriority: number,
  extra: Partial<Pick<InventoryPage, "intent" | "priority" | "conversion" | "primaryKeyword" | "signals" | "enforcement">> = {},
): InventoryPage {
  // The CTR copy (lib/seo/ctr.ts) overrides what buildMetadata renders, so the
  // gates must check that copy. Pricing is filled with the no-DB fallback text.
  const ctr = ctrCopy(path);
  return {
    path,
    family,
    sitemap,
    title: fillCtr(ctr?.title ?? title, null, { titleCase: true }),
    description: fillCtr(ctr?.description ?? description, null),
    lastModified,
    sitemapPriority,
    intent: extra.intent ?? "informational",
    priority: extra.priority ?? "-",
    conversion: extra.conversion ?? "none",
    primaryKeyword: extra.primaryKeyword,
    signals: extra.signals,
    // Everything that exists today was live before the gate: legacy. New
    // families (class×subject, exam, jobs, chapters…) must pass "strict".
    enforcement: extra.enforcement ?? "legacy",
  };
}

export const inventory: InventoryPage[] = [
  ...STATIC_PAGES,
  ...TUITION_INDEX,
  ...SERVICE_PAGES,
  ...CITY_PAGES,
  ...LEARN_PAGES,
  ...SKILL_PAGES,
  ...CLASS_BAND_PAGES,
];

function collisions(key: (p: InventoryPage) => string | undefined): Map<string, string[]> {
  const byValue = new Map<string, string[]>();
  for (const p of inventory) {
    const v = key(p)?.trim().toLowerCase();
    if (!v) continue;
    byValue.set(v, [...(byValue.get(v) ?? []), p.path]);
  }
  return byValue;
}

let cache: GatedPage[] | null = null;

/** Every inventory page with its quality-gate verdict (memoised — inputs are static). */
export function gatedInventory(): GatedPage[] {
  if (cache) return cache;
  const kw = collisions((p) => p.primaryKeyword);
  const titles = collisions((p) => p.title);
  const descs = collisions((p) => p.description);
  const others = (map: Map<string, string[]>, value: string | undefined, self: string) =>
    (value ? map.get(value.trim().toLowerCase()) ?? [] : []).filter((p) => p !== self);

  cache = inventory.map((p) => ({
    ...p,
    verdict: evaluateGate({
      path: p.path,
      family: p.family,
      enforcement: p.enforcement,
      signals: p.signals,
      primaryKeyword: p.primaryKeyword,
      title: p.title,
      description: p.description,
      redirected: isRedirectedPath(p.path),
      duplicateKeywordWith: others(kw, p.primaryKeyword, p.path),
      duplicateTitleWith: others(titles, p.title, p.path),
      duplicateDescriptionWith: others(descs, p.description, p.path),
    }),
  }));
  return cache;
}

/** robots verdict for a path. Unknown paths default to indexable (hand-written pages). */
export function robotsFor(path: string): { index: boolean } {
  const hit = gatedInventory().find((p) => p.path === path);
  return { index: hit ? hit.verdict.indexable : !isRedirectedPath(path) };
}

/** Indexable pages for one split sitemap. */
export function sitemapEntries(group: SitemapGroup): GatedPage[] {
  return gatedInventory().filter((p) => p.sitemap === group && p.verdict.indexable);
}
