import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { InlineLeadForm, type InlineLeadFormProps } from "@/components/leads/InlineLeadForm";
import { StickyLeadBar } from "@/components/leads/StickyLeadBar";

/**
 * Shared hero for every money page (tuition, remedial, exam, city): the answer
 * and promise on the left, the four-field lead form on the right, so a visitor
 * can convert without leaving the page. Also mounts the mobile StickyLeadBar.
 *
 * Highlights must be facts about the service, never invented outcomes,
 * ratings or student counts (see public/llms.txt).
 */
export function MoneyPageHero({
  breadcrumbs,
  eyebrow,
  h1,
  usp,
  intro,
  highlights,
  form,
  updated,
}: {
  breadcrumbs: { name: string; path: string }[];
  /** ISO date (YYYY-MM-DD) of the last real content update, shown as "Updated December 2026". */
  updated?: string;
  eyebrow?: ReactNode;
  h1: string;
  usp: string;
  intro: string;
  highlights?: string[];
  form: InlineLeadFormProps;
}) {
  return (
    <>
      <Section className="pb-10 pt-8 sm:pt-12">
        <Breadcrumbs items={breadcrumbs} />
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-12">
          <div className="flex flex-col gap-5">
            {eyebrow}
            <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">{h1}</h1>
            <p className="text-lg font-medium text-ink">{usp}</p>
            <p className="text-base leading-relaxed text-muted sm:text-lg">{intro}</p>
            {updated ? (
              <p className="text-sm text-muted">
                Updated{" "}
                <time dateTime={updated}>
                  {new Date(`${updated}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}
                </time>
              </p>
            ) : null}
            {highlights && highlights.length > 0 ? (
              <ul className="flex flex-col gap-2.5 pt-1">
                {highlights.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-ink sm:text-base">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <InlineLeadForm {...form} />
        </div>
      </Section>
      <StickyLeadBar
        pageFamily={form.pageFamily}
        context={{ classLevel: form.defaultClass, subject: form.defaultSubject, board: form.board, need: form.need }}
      />
    </>
  );
}

/** Service facts that are true on every tuition page — safe default highlights. */
export const TUITION_HIGHLIGHTS = [
  "Strictly one mentor, one student — never a batch",
  "A topic-level learning-gap assessment before the first session",
  "CBSE, ICSE, IGCSE, IB and State-board syllabi",
];
