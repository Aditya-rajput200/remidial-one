// Decides when a blog post's public "Updated" date (BlogPost.contentUpdatedAt)
// moves. Google Discover and Search treat dateModified as a freshness signal
// and penalise dates bumped without real changes — so tag edits, cover swaps,
// SEO-field tweaks and typo fixes must not count. Pure; unit-tested.

/** Share of words added or removed (vs the longer version) that counts as a real update. */
export const MATERIAL_CHANGE_RATIO = 0.05;

type PostText = { title: string; excerpt: string; content: string };

function words(text: string): string[] {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Bag-of-words change between two versions: the larger of words added and
 * words removed, over the longer version's word count. Reordering paragraphs
 * scores 0; rewriting or adding a section scores roughly its share of the
 * article.
 */
export function textChangeRatio(before: string, after: string): number {
  const a = words(before);
  const b = words(after);
  const total = Math.max(a.length, b.length);
  if (total === 0) return 0;
  const counts = new Map<string, number>();
  for (const w of a) counts.set(w, (counts.get(w) ?? 0) + 1);
  for (const w of b) counts.set(w, (counts.get(w) ?? 0) - 1);
  let removed = 0;
  let added = 0;
  for (const n of counts.values()) {
    if (n > 0) removed += n;
    else added -= n;
  }
  return Math.max(added, removed) / total;
}

const normTitle = (t: string) => words(t).join(" ");

export function isMaterialChange(before: PostText, after: PostText): boolean {
  if (normTitle(before.title) !== normTitle(after.title)) return true;
  const full = (p: PostText) => `${p.excerpt}\n${p.content}`;
  return textChangeRatio(full(before), full(after)) >= MATERIAL_CHANGE_RATIO;
}

/**
 * The `contentUpdatedAt` patch for a BlogPost write, or {} to leave it alone.
 * - First publish: the post's content is new as of now.
 * - Edit to a live post (or a re-publish): only when the text changed materially.
 * - Anything else (drafts, review states): untouched — not public yet.
 */
export function contentUpdatedPatch(
  existing: (PostText & { status: string }) | null,
  next: { status: string } & Partial<PostText>,
  now: Date = new Date(),
): { contentUpdatedAt?: Date } {
  if (next.status !== "PUBLISHED") return {};
  if (!existing || existing.status !== "PUBLISHED") return { contentUpdatedAt: now };
  const after: PostText = {
    title: next.title ?? existing.title,
    excerpt: next.excerpt ?? existing.excerpt,
    content: next.content ?? existing.content,
  };
  return isMaterialChange(existing, after) ? { contentUpdatedAt: now } : {};
}

/** The date a published post's text last really changed — for "Updated", dateModified and sitemap lastmod. */
export function contentModifiedAt(post: { contentUpdatedAt: Date | null; publishedAt: Date | null; createdAt: Date }): Date {
  return post.contentUpdatedAt ?? post.publishedAt ?? post.createdAt;
}
