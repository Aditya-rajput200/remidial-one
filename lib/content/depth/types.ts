// Shape of the "deep content" layer that turns each /online-tuition page into
// a full, page-specific resource (syllabus, weightage charts, learning gaps,
// method, exam facts, parent guidance, FAQs, keyword cluster).
//
// Rules for anything written into these files:
// - Facts (marks, chapters, exam names, boards) must be verifiable; cite the
//   source in `sourceUrl`. Curriculum numbers come from lib/content/curriculum.ts.
// - "Learning gaps" are the misconceptions a subject is known for, described
//   qualitatively. Never attach percentages or student counts: we have no
//   assessment dataset yet (see lib/seo/inventory.ts).
// - No fees, ratings, reviews, mentor names or outcome promises.

import type { SubjectKey } from "@/lib/content/curriculum";

export type Faq = { question: string; answer: string };

export type GapItem = { title: string; detail: string };

export type Step = { title: string; description: string };

export type Fact = { label: string; value: string };

export type RelatedLink = { label: string; href: string };

export type DepthContent = {
  /** Short, direct answer to the page's main question (AEO answer block). */
  answer: { question: string; answer: string };
  /** Charts to render, as [subject, class] pairs from lib/content/curriculum.ts. */
  charts?: [SubjectKey, number][];
  syllabus: {
    heading: string;
    intro: string;
    /** Extra syllabus blocks for content that has no CBSE marks table (Classes 5–8, other boards). */
    areas?: { heading: string; items: string[] }[];
  };
  ladder?: { title: string; caption: string; rungs: string[] };
  gaps: { heading: string; intro: string; items: GapItem[] };
  approach: { heading: string; intro: string; steps: Step[] };
  examFacts?: { heading: string; facts: Fact[]; caption?: string; sourceUrl?: string; sourceLabel?: string };
  comparison?: { title: string; columns: string[]; rows: { label: string; cells: string[] }[]; caption?: string; sourceUrl?: string; sourceLabel?: string };
  guide: { heading: string; paragraphs: string[] };
  faqs: Faq[];
  keywords: {
    /** Close variants / secondary terms this page legitimately answers. */
    secondary: string[];
    /** Descriptive links to the page that owns each related intent. */
    related: RelatedLink[];
  };
};
