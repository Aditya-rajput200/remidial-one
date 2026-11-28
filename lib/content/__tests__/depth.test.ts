import { describe, expect, it } from "vitest";
import { curriculum, weightageTotal } from "@/lib/content/curriculum";
import { getDepth, depthCharts, depthText, cityDepth } from "@/lib/content/depth";
import { remedialDepth } from "@/lib/content/depth/remedial";
import { coreDepth } from "@/lib/content/depth/core";
import { servicePages } from "@/lib/content/onlineTuition";
import { cityPages } from "@/lib/content/cities";
import { concepts, learnSubjects } from "@/lib/content/learn";
import { inventory, gatedInventory } from "@/lib/seo/inventory";
import { countWords } from "@/lib/seo/quality";

const knownPaths = new Set([
  ...inventory.map((p) => p.path),
  ...concepts.map((c) => `/learn/${c.subjectSlug}/${c.slug}`),
  ...learnSubjects.map((s) => `/learn/${s.slug}`),
]);

// Patterns that would indicate invented outcome data in editorial copy.
const FABRICATION = [/\b\d{1,3}\s?%\s+of\s+(students|children|parents)/i, /(?<!class\s)\b\d[\d,]*\+?\s+(students|parents|families|mentors)\b/i, /₹\s?\d/, /\brated\s+\d/i];

describe("verified curriculum data", () => {
  it("every CBSE weightage table adds up to the theory paper", () => {
    for (const c of curriculum) expect(weightageTotal(c), `${c.subject} class ${c.classN}`).toBe(c.theory);
  });

  it("theory + internal is 100 for every paper", () => {
    for (const c of curriculum) expect(c.theory + c.internal, `${c.subject} class ${c.classN}`).toBe(100);
  });

  it("every unit lists at least one chapter and every entry cites an official CBSE document", () => {
    for (const c of curriculum) {
      expect(c.sourceUrl).toMatch(/^https:\/\/cbseacademic\.nic\.in\//);
      for (const u of c.units) expect(u.chapters.length).toBeGreaterThan(0);
    }
  });
});

describe("deep content coverage", () => {
  it("every /online-tuition service page has deep content, and every chart it asks for exists", () => {
    for (const p of servicePages) {
      const d = getDepth(p.slug);
      expect(d, p.slug).toBeDefined();
      expect(depthCharts(d!).length, p.slug).toBe(d!.charts?.length ?? 0);
    }
  });

  it("every city page has verified local data with sources", () => {
    for (const c of cityPages) {
      const local = cityDepth[c.slug];
      expect(local, c.slug).toBeDefined();
      expect(local.facts.length).toBeGreaterThanOrEqual(4);
      expect(local.sources.length).toBeGreaterThan(0);
    }
  });

  it("service pages carry 500+ words of deep content on top of the existing page copy", () => {
    for (const p of servicePages) expect(countWords(depthText(getDepth(p.slug)!)), p.slug).toBeGreaterThanOrEqual(500);
  });

  it("every related link points at a real, non-redirected page", () => {
    const links = [
      ...servicePages.flatMap((p) => getDepth(p.slug)!.keywords.related),
      ...Object.values(cityDepth).flatMap((c) => c.keywords.related),
      ...remedialDepth.related,
      ...remedialDepth.bySubject.items.map((i) => ({ label: i.subject, href: i.href })),
    ];
    for (const l of links) expect(knownPaths.has(l.href), `${l.label} → ${l.href}`).toBe(true);
  });

  it("no page links to itself as 'related'", () => {
    for (const p of servicePages) {
      for (const l of getDepth(p.slug)!.keywords.related) expect(l.href).not.toBe(`/online-tuition/${p.slug}`);
    }
  });

  it("contains no invented statistics, prices or ratings", () => {
    const corpus = [
      ...servicePages.flatMap((p) => depthText(getDepth(p.slug)!)),
      ...Object.values(cityDepth).flatMap((c) => [c.answer.answer, ...c.guide.paragraphs, ...c.localGaps.items.map((g) => g.detail), ...c.faqs.map((f) => f.answer)]),
      remedialDepth.answer.answer,
      ...remedialDepth.catchUp.paragraphs,
      coreDepth.answer.answer,
      ...coreDepth.choose.paragraphs,
    ];
    for (const text of corpus) for (const re of FABRICATION) expect(re.test(text), text.slice(0, 80)).toBe(false);
  });
});

describe("gate verdicts after the content upgrade", () => {
  it("every tuition, city and remedial page clears the word, section, link and syllabus/local-facts rules", () => {
    const content = new Set(["word-count", "data-sections", "internal-links", "section:syllabus", "section:local-facts", "section:process", "signals"]);
    for (const p of gatedInventory()) {
      if (!["tuition-subject", "tuition-class", "tuition-board", "tuition-city", "remedial"].includes(p.family)) continue;
      const contentFailures = p.verdict.failures.filter((f) => content.has(f.rule));
      expect(contentFailures, p.path).toEqual([]);
    }
  });
});
