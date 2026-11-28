// The programmatic-page quality gate from the SEO plan (§9). Pure functions —
// no content imports — so the rules are unit-tested in isolation and the same
// verdict drives robots meta, sitemap inclusion and the audit report.
//
// Two enforcement levels, deliberately:
//  - "strict": every NEW page family. A blocking failure = noindex + left out
//    of the sitemap until the data exists. This is what stops thin, templated
//    pages from ever going live.
//  - "legacy": pages that were already live and may hold rankings. Their
//    failures are reported (the audit lists them as work to do) but only a
//    redirect conflict de-indexes them — silently noindexing pages with
//    existing impressions would be a self-inflicted traffic loss.

export type PageFamily =
  | "home"
  | "static"
  | "tuition-core"
  | "tuition-index"
  | "tuition-subject"
  | "tuition-class"
  | "tuition-board"
  | "tuition-class-subject"
  | "tuition-board-class-subject"
  | "tuition-city"
  | "home-tuition"
  | "remedial"
  | "exam"
  | "learn-hub"
  | "learn-subject"
  | "learn-concept"
  | "learn-chapter"
  | "skills"
  | "mentor-profile"
  | "mentor-acquisition"
  | "job-posting"
  | "mentor-guide"
  | "blog"
  | "tool";

/** Data-backed content blocks a page can carry. Only REAL data counts. */
export type SectionKey =
  | "syllabus"
  | "learning-gaps"
  | "mentors"
  | "fees"
  | "reviews"
  | "faqs"
  | "worked-examples"
  | "data-table"
  | "exam-facts"
  | "local-facts"
  | "process"
  | "comparison"
  | "quiz"
  | "job-facts";

export type QualitySignals = {
  /** Approximate count of page-SPECIFIC words (shared template copy excluded). */
  words: number;
  sections: SectionKey[];
  /** Contextual internal links in the page body (excl. global nav/footer). */
  internalLinks: number;
  leadForm: boolean;
  feeRange: boolean;
  realMentors: number;
};

export type Enforcement = "strict" | "legacy";

export type GateFailure = { rule: string; message: string; blocking: boolean };

export type GateInput = {
  path: string;
  family: PageFamily;
  enforcement: Enforcement;
  signals?: QualitySignals;
  primaryKeyword?: string;
  title: string;
  description: string;
  redirected: boolean;
  /** Keyword/title/description collisions, computed across the whole inventory. */
  duplicateKeywordWith?: string[];
  duplicateTitleWith?: string[];
  duplicateDescriptionWith?: string[];
};

/**
 * `failures` are page-quality problems. `pending` lists business data a live
 * page is still waiting on (real fee ranges, verified mentors): reported, but
 * not an issue with the page itself. On strict (new) families the same data
 * is a blocking failure, so those pages can't launch without it.
 */
export type GateVerdict = { indexable: boolean; failures: GateFailure[]; pending: GateFailure[] };

type Profile = {
  minWords?: number;
  minSections?: number;
  minLinks?: number;
  leadForm?: boolean;
  feeRange?: boolean;
  realMentor?: boolean;
  requiredSections?: SectionKey[];
};

const MONEY: Profile = { minWords: 600, minSections: 5, minLinks: 3, leadForm: true, feeRange: true };
const TUITION: Profile = { ...MONEY, realMentor: true, requiredSections: ["syllabus"] };

// Families without a profile (home, static, hubs, blog) are not gated: they
// are hand-written, singular pages, not programmatic output.
const PROFILES: Partial<Record<PageFamily, Profile>> = {
  "tuition-subject": TUITION,
  "tuition-class": TUITION,
  "tuition-board": TUITION,
  "tuition-class-subject": TUITION,
  "tuition-board-class-subject": TUITION,
  "tuition-city": { ...TUITION, requiredSections: ["local-facts"] },
  "home-tuition": { ...TUITION, requiredSections: ["local-facts"] },
  remedial: { ...MONEY, requiredSections: ["process"] },
  exam: { ...MONEY, feeRange: false, requiredSections: ["exam-facts"] },
  "learn-concept": { minWords: 250, minSections: 2, minLinks: 2 },
  "learn-chapter": { minWords: 600, minSections: 3, minLinks: 2, requiredSections: ["worked-examples"] },
  "job-posting": { minWords: 250, minLinks: 2, leadForm: true, requiredSections: ["job-facts"] },
  "mentor-profile": { minWords: 120, minLinks: 2, realMentor: true },
  "mentor-guide": { minWords: 600, minSections: 2, minLinks: 3 },
};

export function evaluateGate(input: GateInput): GateVerdict {
  const failures: GateFailure[] = [];
  const pending: GateFailure[] = [];
  const strict = input.enforcement === "strict";
  const add = (rule: string, message: string, alwaysBlocking = false) =>
    failures.push({ rule, message, blocking: alwaysBlocking || strict });
  const needData = (rule: string, message: string) =>
    strict ? failures.push({ rule, message, blocking: true }) : pending.push({ rule, message, blocking: false });

  // Universal rules.
  if (input.redirected) add("not-redirected", "Path is 301-redirected — it must not be indexed or listed.", true);
  if (!input.title.trim()) add("title", "Missing <title>.");
  if (input.duplicateTitleWith?.length) add("unique-title", `Title duplicates ${input.duplicateTitleWith.join(", ")}.`);
  if (input.duplicateDescriptionWith?.length) {
    add("unique-description", `Meta description duplicates ${input.duplicateDescriptionWith.join(", ")}.`);
  }

  const profile = PROFILES[input.family];
  if (profile) {
    // Only checked for registry-driven families, where the inventory holds the
    // page's real meta description (static pages define theirs inline).
    if (input.description.trim().length < 70) add("description", "Meta description missing or under 70 characters.");
    if (!input.primaryKeyword) add("primary-keyword", "No primary keyword / search intent assigned.");
    if (input.duplicateKeywordWith?.length) {
      add("cannibalization", `Primary keyword also targeted by ${input.duplicateKeywordWith.join(", ")}.`);
    }
    const s = input.signals;
    if (!s) {
      add("signals", "No quality signals recorded for a gated family.");
    } else {
      if (profile.minWords && s.words < profile.minWords) {
        add("word-count", `~${s.words} page-specific words (benchmark ${profile.minWords}+; don't pad — add real data).`);
      }
      if (profile.minSections && s.sections.length < profile.minSections) {
        add("data-sections", `${s.sections.length} data-backed sections (${s.sections.join(", ") || "none"}); need ${profile.minSections}+.`);
      }
      for (const req of profile.requiredSections ?? []) {
        if (!s.sections.includes(req)) add(`section:${req}`, `Required section "${req}" has no real data.`);
      }
      if (profile.minLinks && s.internalLinks < profile.minLinks) {
        add("internal-links", `${s.internalLinks} contextual internal links; need ${profile.minLinks}+.`);
      }
      if (profile.leadForm && !s.leadForm) add("lead-form", "Money page has no inline lead form.");
      if (profile.feeRange && !s.feeRange) needData("fee-range", "No real, visible fee range (fees must come from actual pricing data).");
      if (profile.realMentor && s.realMentors < 1) needData("real-mentor", "No verified, publishable mentor matches this page.");
    }
  }

  return { indexable: !failures.some((f) => f.blocking), failures, pending };
}

/** Rough word count of page-specific copy. */
export function countWords(...parts: (string | string[] | undefined | null)[]): number {
  let n = 0;
  for (const part of parts) {
    const list = Array.isArray(part) ? part : part ? [part] : [];
    for (const text of list) n += text.split(/\s+/).filter(Boolean).length;
  }
  return n;
}
