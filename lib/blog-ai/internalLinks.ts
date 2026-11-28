// Client-safe (no "server-only"): shared by the server-side publish converter
// (lib/blog-ai/markdown.ts) and the client draft preview
// (components/admin/blog-ai/renderMarkdown.ts) so both resolve the AI's
// `[LINK: anchor -> target type]` placeholders to the same real site routes.

export type InternalLink = { anchorText: string; targetUrl: string };

export const LINK_PLACEHOLDER = /\[LINK:\s*([^\]]+?)\s*->\s*([^\]]+?)\s*\]/gi;

// Ordered substring rules against the model's free-text "target page type";
// first match wins. Keep the specific rules (board pages) above the generic
// ones (/online-tuition).
const TARGET_ROUTES: { match: RegExp; url: string }[] = [
  { match: /\bcbse\b/i, url: "/online-tuition/cbse" },
  { match: /\bicse\b/i, url: "/online-tuition/icse" },
  { match: /state board/i, url: "/online-tuition/state-board" },
  { match: /counsel|consult|contact|enquir|inquir|\blead\b|\bdemo\b|booking|book (a|free|your)/i, url: "/book-counselling" },
  { match: /gap assessment|assessment|diagnos|\btest\b|evaluat/i, url: "/learning-gap-assessment" },
  { match: /remedial/i, url: "/remedial-classes" },
  { match: /personali[sz]ed|individual learning|tailored/i, url: "/personalized-learning" },
  { match: /one[- ]to[- ]one|1[- ]to[- ]1|1:1|private tuition|individual tuition/i, url: "/one-to-one-tuition" },
  { match: /become a mentor|join as|hiring|teach with|career/i, url: "/become-a-mentor" },
  // Tutor mentions link to the tuition money page, not /mentors (which has no
  // published profiles yet — a dead end for a reader ready to act).
  { match: /mentor|tutor|teacher/i, url: "/online-tuition" },
  { match: /how it works|method|process|approach/i, url: "/one-to-one-tuition#how-it-works" },
  { match: /pricing|price|cost|\bfee\b|\bplan\b/i, url: "/one-to-one-tuition" },
  { match: /online tuition|online class|online coaching/i, url: "/online-tuition" },
  { match: /learn|library|concept|study guide|resource/i, url: "/learn" },
  { match: /subject/i, url: "/online-tuition/all-classes-and-subjects" },
  { match: /\bclass(es)?\b|\bgrade\b/i, url: "/classes" },
  { match: /skill/i, url: "/skills" },
  { match: /faq|frequently asked|common question/i, url: "/faq" },
  { match: /about|team|our story|who we are/i, url: "/about" },
  { match: /blog|article|post/i, url: "/blog" },
  { match: /home|landing/i, url: "/" },
];

/**
 * Maps a free-text target type to a real route, or `null` when nothing in the
 * vocabulary genuinely matches. There is deliberately NO generic fallback —
 * a dropped link is invisible; a link that silently points at an unrelated
 * page is a trust problem.
 */
export function resolveTargetType(targetType: string): string | null {
  for (const rule of TARGET_ROUTES) {
    if (rule.match.test(targetType)) return rule.url;
  }
  return null;
}

/**
 * Replaces every `[LINK: anchor -> target type]` placeholder with a real
 * markdown link. `overrides` (from the human-edited internalLinks editor)
 * take precedence, matched case-insensitively on anchor text. A placeholder
 * whose target type matches nothing (and has no override) is stripped down to
 * its plain anchor text rather than pointed at a fallback page.
 */
export function resolveInternalLinks(
  markdown: string,
  overrides: InternalLink[] = [],
): { markdown: string; links: InternalLink[]; dropped: string[] } {
  const overrideByAnchor = new Map(overrides.map((l) => [l.anchorText.trim().toLowerCase(), l.targetUrl]));
  const links: InternalLink[] = [];
  const dropped: string[] = [];

  const out = markdown.replace(LINK_PLACEHOLDER, (_full, anchor: string, targetType: string) => {
    const anchorText = anchor.trim();
    const targetUrl = overrideByAnchor.get(anchorText.toLowerCase()) || resolveTargetType(targetType.trim());
    if (!targetUrl) {
      dropped.push(`${anchorText} -> ${targetType.trim()}`);
      return anchorText; // plain text, no link
    }
    links.push({ anchorText, targetUrl });
    return `[${anchorText}](${targetUrl})`;
  });

  return { markdown: out, links, dropped };
}

/** True while any `[LINK: ... -> ...]` placeholder is still unresolved. */
export function hasUnresolvedLinkPlaceholders(markdown: string): boolean {
  LINK_PLACEHOLDER.lastIndex = 0;
  return LINK_PLACEHOLDER.test(markdown);
}
