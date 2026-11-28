import Link from "next/link";
import { AlertCircle, ArrowUpRight, BookOpen } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import {
  ComparisonTable,
  FactSheet,
  FlowDiagram,
  LadderDiagram,
  WeightageChart,
} from "@/components/content/Charts";
import type { DepthContent } from "@/lib/content/depth/types";
import type { CurriculumEntry } from "@/lib/content/curriculum";
import type { Faq, GapItem, RelatedLink } from "@/lib/content/depth/types";

// Shared building blocks for the deep content on tuition, city and remedial
// pages. Every block is server-rendered HTML so it's crawlable and answerable.

/** Answer-first block: the page's main question with a short, quotable answer. */
export function AnswerBlock({ question, answer }: { question: string; answer: string }) {
  return (
    <Section className="py-10 sm:py-12 lg:py-14" tone="surface">
      <div className="max-w-3xl rounded-2xl border-l-4 border-lime-deep bg-white p-6 sm:p-8" id="quick-answer">
        <p className="text-xs font-semibold uppercase tracking-wide text-lime-deep">Quick answer</p>
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">{question}</h2>
        <p className="mt-3 text-base leading-relaxed text-ink/85 sm:text-lg" data-speakable>
          {answer}
        </p>
      </div>
    </Section>
  );
}

/** Syllabus section: weightage charts, chapter lists per unit, and extra topic areas. */
export function SyllabusSection({
  heading,
  intro,
  charts,
  areas,
  eyebrow = "Syllabus",
}: {
  heading: string;
  intro: string;
  charts: CurriculumEntry[];
  areas?: { heading: string; items: string[] }[];
  eyebrow?: string;
}) {
  return (
    <Section id="syllabus">
      <SectionHeading eyebrow={eyebrow} title={heading} description={intro} />
      {charts.length > 0 ? (
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {charts.map((c) => (
            <WeightageChart key={`${c.subject}-${c.classN}`} entry={c} />
          ))}
        </div>
      ) : null}

      {charts.length > 0 ? (
        <div className="mt-10">
          <h3 className="text-lg font-semibold text-ink">Chapters in each unit</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {charts.map((c) => (
              <details key={`ch-${c.subject}-${c.classN}`} className="group rounded-2xl border border-border bg-white p-5" open={charts.length <= 2}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-lime-deep" aria-hidden />
                    Class {c.classN} {c.subjectName}: {c.units.reduce((n, u) => n + u.chapters.length, 0)} chapters
                  </span>
                  <span className="text-xs font-normal text-muted group-open:hidden">Show</span>
                </summary>
                <div className="mt-4 flex flex-col gap-4">
                  {c.units.map((u) => (
                    <div key={u.name}>
                      <p className="text-sm font-semibold text-ink">
                        {u.name}
                        {u.marks !== undefined ? <span className="ml-1.5 font-normal text-muted">({u.marks} marks)</span> : null}
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1 pl-4 text-sm text-muted">
                        {u.chapters.map((ch) => (
                          <li key={ch} className="list-disc">
                            {ch}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      ) : null}

      {areas && areas.length > 0 ? (
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {areas.map((a) => (
            <div key={a.heading} className="rounded-2xl border border-border bg-surface p-5">
              <h3 className="text-base font-semibold text-ink">{a.heading}</h3>
              <ul className="mt-3 flex flex-col gap-2 pl-4 text-sm leading-relaxed text-muted">
                {a.items.map((i) => (
                  <li key={i} className="list-disc">
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </Section>
  );
}

/** Auto-built "papers at a glance" table when a page charts more than one paper. */
export function PapersAtAGlance({ charts }: { charts: CurriculumEntry[] }) {
  if (charts.length < 2) return null;
  return (
    <ComparisonTable
      className="mt-6"
      title="Papers at a glance"
      columns={["Class", "Theory", "Internal / practical", "Heaviest unit"]}
      rows={charts.map((c) => {
        const top = [...c.weightage].sort((a, b) => b.marks - a.marks)[0];
        return {
          label: c.subjectName,
          cells: [`Class ${c.classN}`, `${c.theory} marks`, `${c.internal} marks`, `${top.label} (${top.marks})`],
        };
      })}
      caption={`CBSE ${charts[0].session}. Marks as printed in each subject's curriculum document.`}
    />
  );
}

/** A learning-gap checklist: what to look for, never statistics. */
export function GapChecklist({ heading, intro, items, eyebrow = "Learning gaps" }: { heading: string; intro: string; items: GapItem[]; eyebrow?: string }) {
  return (
    <div>
      <SectionHeading eyebrow={eyebrow} title={heading} description={intro} />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {items.map((g) => (
          <li key={g.title} className="flex gap-3 rounded-2xl border border-border bg-white p-5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-lime-deep" aria-hidden />
            <div>
              <h3 className="text-sm font-semibold text-ink sm:text-base">{g.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{g.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Long-form guidance in readable prose. */
export function GuideProse({ heading, paragraphs, eyebrow = "Guide for parents" }: { heading: string; paragraphs: string[]; eyebrow?: string }) {
  return (
    <Section>
      <div className="max-w-3xl">
        <SectionHeading eyebrow={eyebrow} title={heading} />
        <div className="mt-6 flex flex-col gap-5">
          {paragraphs.map((p) => (
            <p key={p.slice(0, 40)} className="text-base leading-relaxed text-ink/80 sm:text-lg">
              {p}
            </p>
          ))}
        </div>
      </div>
    </Section>
  );
}

/** Descriptive internal links to the pages that own related intents. */
export function RelatedLinks({ links, title = "Related tuition and learning pages" }: { links: RelatedLink[]; title?: string }) {
  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="flex h-full items-center justify-between gap-3 rounded-xl border border-border bg-white px-4 py-3 text-sm font-medium text-ink transition hover:border-ink"
            >
              {l.label}
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Full deep-content stack for a /online-tuition service page (between hero and FAQ). */
export function ServiceDepth({ depth, charts }: { depth: DepthContent; charts: CurriculumEntry[] }) {
  return (
    <>
      <AnswerBlock question={depth.answer.question} answer={depth.answer.answer} />
      <SyllabusSection heading={depth.syllabus.heading} intro={depth.syllabus.intro} charts={charts} areas={depth.syllabus.areas} />

      <Section tone="surface">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <GapChecklist heading={depth.gaps.heading} intro={depth.gaps.intro} items={depth.gaps.items} />
          {depth.ladder ? <LadderDiagram title={depth.ladder.title} caption={depth.ladder.caption} rungs={depth.ladder.rungs} className="lg:mt-24" /> : null}
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="How it works" title={depth.approach.heading} description={depth.approach.intro} />
        <FlowDiagram className="mt-8" title="The session plan, step by step" steps={depth.approach.steps} />
      </Section>

      {depth.examFacts || depth.comparison || charts.length > 1 ? (
        <Section tone="surface">
          <SectionHeading eyebrow="Exam facts" title={depth.examFacts?.heading ?? depth.comparison?.title ?? "Papers at a glance"} />
          <div className="mt-8 grid gap-6">
            {depth.examFacts ? (
              <FactSheet
                title="Key facts"
                facts={depth.examFacts.facts}
                caption={depth.examFacts.caption}
                sourceUrl={depth.examFacts.sourceUrl}
                sourceLabel={depth.examFacts.sourceLabel}
              />
            ) : null}
            <PapersAtAGlance charts={charts} />
            {depth.comparison ? (
              <ComparisonTable
                title={depth.comparison.title}
                columns={depth.comparison.columns}
                rows={depth.comparison.rows}
                caption={depth.comparison.caption}
                sourceUrl={depth.comparison.sourceUrl}
                sourceLabel={depth.comparison.sourceLabel}
              />
            ) : null}
          </div>
        </Section>
      ) : null}

      <GuideProse heading={depth.guide.heading} paragraphs={depth.guide.paragraphs} />
    </>
  );
}

export function mergeFaqs(...lists: Faq[][]): Faq[] {
  const seen = new Set<string>();
  return lists.flat().filter((f) => {
    const k = f.question.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
