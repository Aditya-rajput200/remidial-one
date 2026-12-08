import { CheckCircle2 } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FlowDiagram } from "@/components/content/Charts";
import { RelatedLinks } from "@/components/content/DepthSections";
import { PricingSection } from "@/components/content/PricingSection";
import { ENROL_STEPS, MENTOR_VETTING, type CommercialContent, type CommercialSection } from "@/lib/content/depth/commercial";
import { fillPricing, getPublicPricing } from "@/lib/plans/publicPricing";

// Renders the buying-intent layer (lib/content/depth/commercial.ts) on a
// tuition page: selection guidance, fees (live), mentor vetting and the
// enrolment steps. FAQs are merged by the page so they reach FAQPage schema.

function Block({ s, tone, fill }: { s: CommercialSection; tone: "white" | "surface"; fill: (t: string) => string }) {
  return (
    <Section tone={tone}>
      <div className="max-w-3xl">
        <SectionHeading eyebrow={s.eyebrow} title={fill(s.heading)} />
        {s.paragraphs?.map((p) => (
          <p key={p.slice(0, 48)} className="mt-5 text-base leading-relaxed text-ink/80 sm:text-lg">
            {fill(p)}
          </p>
        ))}
      </div>
      {s.points?.length ? (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {s.points.map((pt) => (
            <li key={pt.title} className="flex gap-3 rounded-2xl border border-border bg-white p-5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-lime-deep" aria-hidden />
              <div>
                <h3 className="text-sm font-semibold text-ink sm:text-base">{pt.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{fill(pt.detail)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {s.links?.length ? (
        <div className="mt-8">
          <RelatedLinks links={s.links} title="Related pages" />
        </div>
      ) : null}
    </Section>
  );
}

export async function CommercialSections({ path, content }: { path: string; content: CommercialContent }) {
  const pricing = await getPublicPricing();
  const fill = (t: string) => fillPricing(t, pricing);
  const blocks = [...content.sections, ...(content.vetting ? [MENTOR_VETTING] : [])];
  return (
    <>
      {blocks.map((s, i) => (
        <Block key={s.heading} s={s} tone={i % 2 === 0 ? "white" : "surface"} fill={fill} />
      ))}
      {content.fees ? (
        <PricingSection
          path={path}
          from={content.fees.from}
          to={content.fees.to}
          heading={content.fees.heading}
          intro={content.fees.intro}
          tone={blocks.length % 2 === 0 ? "white" : "surface"}
        />
      ) : null}
      {content.enrol ? (
        <Section>
          <SectionHeading eyebrow="Getting started" title="From first message to first class" description="Most families go from enquiry to a first class within a few days." />
          <FlowDiagram className="mt-8" title="How to enrol" steps={ENROL_STEPS} />
        </Section>
      ) : null}
    </>
  );
}
