import "server-only";
import { prisma } from "@/lib/db/prisma";

/**
 * Lightweight near-duplicate check — no embeddings dependency. Compares a new
 * topic + primary keyword against recently published BlogPosts and existing
 * AiBlogDrafts using token-set (Jaccard) similarity on normalised words, plus
 * an exact primary-keyword collision check. Meant to warn in the UI, not to
 * block.
 */

const STOP = new Set([
  "the", "a", "an", "and", "or", "for", "to", "of", "in", "on", "with", "your", "you",
  "how", "what", "why", "is", "are", "best", "guide", "tips", "vs", "versus", "should",
]);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

export type SimilarMatch = { kind: "published" | "draft"; title: string; slug: string | null; score: number };

type Candidate = {
  kind: "published" | "draft";
  title: string;
  slug: string | null;
  tokens: Set<string>;
  primaryKeyword: string | null;
};

/** Loads the corpus once (call before matching many topics in a loop). */
export async function loadSimilarityCorpus(excludeDraftId?: string): Promise<Candidate[]> {
  const [posts, drafts] = await Promise.all([
    prisma.blogPost.findMany({
      where: { status: "PUBLISHED" },
      select: { title: true, slug: true },
      orderBy: { publishedAt: "desc" },
      take: 300,
    }),
    prisma.aiBlogDraft.findMany({
      where: { status: { not: "REJECTED" }, ...(excludeDraftId ? { id: { not: excludeDraftId } } : {}) },
      select: { title: true, topic: true, slug: true, primaryKeyword: true },
      orderBy: { updatedAt: "desc" },
      take: 300,
    }),
  ]);
  return [
    ...posts.map((p): Candidate => ({ kind: "published", title: p.title, slug: p.slug, tokens: tokens(p.title), primaryKeyword: null })),
    ...drafts.map(
      (d): Candidate => ({
        kind: "draft",
        title: d.title || d.topic,
        slug: d.slug,
        tokens: tokens(`${d.title} ${d.topic}`),
        primaryKeyword: d.primaryKeyword.trim().toLowerCase(),
      }),
    ),
  ];
}

export function matchTopic(
  corpus: Candidate[],
  topic: string,
  primaryKeyword: string,
  threshold = 0.5,
): SimilarMatch[] {
  const needle = tokens(`${topic} ${primaryKeyword}`);
  const pk = primaryKeyword.trim().toLowerCase();
  const matches: SimilarMatch[] = [];
  for (const c of corpus) {
    const score = Math.max(jaccard(needle, c.tokens), c.primaryKeyword && c.primaryKeyword === pk ? 0.9 : 0);
    if (score >= threshold) matches.push({ kind: c.kind, title: c.title, slug: c.slug, score });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

export async function findSimilarPosts(
  topic: string,
  primaryKeyword: string,
  opts: { threshold?: number; excludeDraftId?: string } = {},
): Promise<SimilarMatch[]> {
  const corpus = await loadSimilarityCorpus(opts.excludeDraftId);
  return matchTopic(corpus, topic, primaryKeyword, opts.threshold ?? 0.5);
}
