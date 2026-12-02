import "server-only";
import { prisma } from "@/lib/db/prisma";
import { slugify } from "@/lib/blog/slugify-client";

/** A free /blog/authors/<slug>, appending -2, -3, … on collision. */
export async function uniqueWriterSlug(name: string, excludeId?: string): Promise<string> {
  const base = slugify(name) || "writer";
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = await prisma.writerProfile.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}
