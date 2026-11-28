import type { DepthContent } from "@/lib/content/depth/types";
import { subjectDepth } from "@/lib/content/depth/subjects";
import { classDepth } from "@/lib/content/depth/classes";
import { boardDepth } from "@/lib/content/depth/boards";
import { curriculumFor, type CurriculumEntry } from "@/lib/content/curriculum";

export type { DepthContent } from "@/lib/content/depth/types";
export { cityDepth, type CityDepth } from "@/lib/content/depth/cities";

const ALL: Record<string, DepthContent> = { ...subjectDepth, ...classDepth, ...boardDepth };

/** Deep content for an /online-tuition/{slug} service page, if written. */
export function getDepth(slug: string): DepthContent | undefined {
  return ALL[slug];
}

/** The curriculum entries a page charts, in the order the page lists them. */
export function depthCharts(depth: DepthContent): CurriculumEntry[] {
  return (depth.charts ?? [])
    .map(([subject, classN]) => curriculumFor(subject, classN))
    .filter((c): c is CurriculumEntry => Boolean(c));
}

/** Every string a visitor reads in the deep sections, for word counts and uniqueness checks. */
export function depthText(depth: DepthContent): string[] {
  const charts = depthCharts(depth);
  return [
    depth.answer.question,
    depth.answer.answer,
    depth.syllabus.heading,
    depth.syllabus.intro,
    ...(depth.syllabus.areas ?? []).flatMap((a) => [a.heading, ...a.items]),
    ...charts.flatMap((c) => [c.note ?? "", ...c.units.flatMap((u) => [u.name, ...u.chapters])]),
    ...(depth.ladder ? [depth.ladder.title, depth.ladder.caption, ...depth.ladder.rungs] : []),
    depth.gaps.heading,
    depth.gaps.intro,
    ...depth.gaps.items.flatMap((g) => [g.title, g.detail]),
    depth.approach.heading,
    depth.approach.intro,
    ...depth.approach.steps.flatMap((s) => [s.title, s.description]),
    ...(depth.examFacts ? [depth.examFacts.heading, ...depth.examFacts.facts.flatMap((f) => [f.label, f.value])] : []),
    ...(depth.comparison ? [depth.comparison.title, ...depth.comparison.rows.flatMap((r) => [r.label, ...r.cells])] : []),
    depth.guide.heading,
    ...depth.guide.paragraphs,
    ...depth.faqs.flatMap((f) => [f.question, f.answer]),
  ].filter(Boolean);
}
