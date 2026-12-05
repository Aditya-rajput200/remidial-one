import { SITE_URL } from "@/lib/seo";
import { brandTitleCard } from "@/lib/og/titleCard";
import { OG_RATIOS, OG_RATIO_KEYS, isOgRatio } from "@/lib/og/ratios";
import { concepts, getConcept, getLearnSubject } from "@/lib/content/learn";

// GET /og/learn/{subject}/{concept}/{16x9|4x3|1x1} — branded title card for
// each /learn concept page, used as og:image and the Article JSON-LD images
// (Google Discover needs a ≥1200px image). Content is authored, so every card
// is prerendered at build time.

const DOMAIN = SITE_URL.replace(/^https?:\/\//, "");

export const dynamicParams = false;

export function generateStaticParams() {
  return concepts.flatMap((c) => OG_RATIO_KEYS.map((ratio) => ({ subject: c.subjectSlug, concept: c.slug, ratio })));
}

export async function GET(_req: Request, ctx: RouteContext<"/og/learn/[subject]/[concept]/[ratio]">) {
  const { subject, concept: conceptSlug, ratio } = await ctx.params;
  const concept = getConcept(subject, conceptSlug);
  if (!concept || !isOgRatio(ratio)) return new Response("Not found", { status: 404 });

  return brandTitleCard({
    title: concept.heading,
    label: getLearnSubject(subject)?.name ?? null,
    footer: `${DOMAIN}/learn`,
    ...OG_RATIOS[ratio],
    cacheControl: "public, max-age=86400, s-maxage=604800",
  });
}
