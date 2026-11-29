// Single source of truth for every permanent (301/308) URL consolidation on the
// marketing site. Consumed by:
//   - next.config.ts   → the actual redirects
//   - app/sitemaps/*   → a redirected path must never appear in a sitemap
//   - lib/seo/inventory → the audit flags any inventory page that redirects
//
// Rule (from the SEO plan): when two URLs serve the same search intent, keep the
// stronger one and 301 the other into it — never run two indexable versions.
// Pure data, no imports, so next.config.ts can load it at build time.

export type SeoRedirect = {
  source: string;
  destination: string;
  /** Why this consolidation exists — kept for future audits. */
  reason: string;
};

// /subjects/{x} duplicated /online-tuition/{x}: same "{subject} tuition" intent,
// two thinner pages competing with each other. /online-tuition/{x} is the
// canonical money page (keyword-map URL, richer template, inline lead form).
const SUBJECT_CONSOLIDATION: SeoRedirect[] = [
  { source: "/subjects", destination: "/online-tuition/all-classes-and-subjects", reason: "Subject hub merged into the tuition family index" },
  { source: "/subjects/mathematics", destination: "/online-tuition/maths", reason: "Duplicate of maths tuition page" },
  { source: "/subjects/physics", destination: "/online-tuition/physics", reason: "Duplicate of physics tuition page" },
  { source: "/subjects/chemistry", destination: "/online-tuition/chemistry", reason: "Duplicate of chemistry tuition page" },
  { source: "/subjects/biology", destination: "/online-tuition/biology", reason: "Duplicate of biology tuition page" },
  { source: "/subjects/english", destination: "/online-tuition/english", reason: "Duplicate of English tuition page" },
  { source: "/subjects/computer-science", destination: "/online-tuition/computer-science", reason: "Duplicate of computer science tuition page" },
  { source: "/subjects/social-science", destination: "/online-tuition/social-science", reason: "Duplicate of social science tuition page" },
  // No dedicated communication-skills page exists; the skills hub covers it.
  { source: "/subjects/communication-skills", destination: "/skills", reason: "Communication skills lives under the skills hub" },
];

const LEGACY: SeoRedirect[] = [
  // Anchored sections on /one-to-one-tuition — old URLs kept alive.
  { source: "/how-it-works", destination: "/one-to-one-tuition#how-it-works", reason: "Merged into 1-to-1 tuition page" },
  { source: "/resources", destination: "/one-to-one-tuition#resources", reason: "Merged into 1-to-1 tuition page" },
  // "home tuition" intent is served by the core online-tuition money page.
  { source: "/home-tuition", destination: "/online-tuition", reason: "Home-tuition alias of the core money page" },
];

// Blog posts that duplicate another post's intent. Only exact duplicates are
// redirected automatically; partial-overlap posts need an editorial merge first.
const BLOG_CONSOLIDATION: SeoRedirect[] = [
  {
    source: "/blog/best-online-one-to-one-tuition-classes-for-cbse-icse-students-2",
    destination: "/blog/best-online-one-to-one-tuition-classes-for-cbse-icse-students",
    reason: "Exact-title duplicate (AI pipeline slug suffix '-2') of the original 2026-09-05 post",
  },
];

export const seoRedirects: SeoRedirect[] = [...SUBJECT_CONSOLIDATION, ...LEGACY, ...BLOG_CONSOLIDATION];

/** Slugs of consolidated blog posts: still in the database, never to be listed or linked. */
export const redirectedBlogSlugs = BLOG_CONSOLIDATION.map((r) => r.source.replace("/blog/", ""));

const redirectedSources = new Set(seoRedirects.map((r) => r.source));

/** True when a path is permanently redirected (so it must not be indexed or listed). */
export function isRedirectedPath(path: string): boolean {
  return redirectedSources.has(path);
}
