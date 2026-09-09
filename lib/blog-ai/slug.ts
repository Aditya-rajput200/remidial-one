import "server-only";
import { prisma } from "@/lib/db/prisma";
import { slugify } from "@/lib/blog/slugify-client";

/**
 * A URL slug that is free in BOTH AiBlogDraft and BlogPost — the draft slug
 * has to survive graduation into a real BlogPost without colliding. Appends
 * -2, -3, ... until free. `excludeDraftId` lets a draft keep its own slug on
 * regenerate.
 */
export async function uniqueBlogAiSlug(source: string, excludeDraftId?: string): Promise<string> {
  const base = slugify(source) || "post";
  let candidate = base;
  let suffix = 2;

  // Bounded loop — realistically resolves in 1–2 iterations.
  for (let i = 0; i < 100; i += 1) {
    const [draftHit, postHit] = await Promise.all([
      prisma.aiBlogDraft.findUnique({ where: { slug: candidate }, select: { id: true } }),
      prisma.blogPost.findUnique({ where: { slug: candidate }, select: { id: true } }),
    ]);
    const draftConflict = draftHit && draftHit.id !== excludeDraftId;
    if (!draftConflict && !postHit) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  // Extremely unlikely — fall back to a timestamp suffix.
  return `${base}-${Date.now().toString(36)}`;
}
