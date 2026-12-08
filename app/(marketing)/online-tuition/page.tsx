import Link from "next/link";
import { Check } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { JsonLd } from "@/components/ui/JsonLd";
import { buildMetadata, servicePageGraph, itemListJsonLd, howToJsonLd } from "@/lib/seo";
import { coreDepth } from "@/lib/content/depth/core";
import { BOARD_COMPARISON } from "@/lib/content/depth/boards";
import { PAGE_LASTMOD } from "@/lib/seo/inventory";
import { AnswerBlock, GapChecklist, GuideProse, mergeFaqs } from "@/components/content/DepthSections";
import { ComparisonTable, FactSheet, FlowDiagram } from "@/components/content/Charts";
import { KeywordCluster } from "@/components/content/KeywordCluster";
import { keywordsFor } from "@/lib/seo/keywords";
import {
  coreServicePage,
  serviceSubjects,
  serviceGrades,
  serviceBoards,
} from "@/lib/content/onlineTuition";
import { learnSubjects } from "@/lib/content/learn";
import { cityPages } from "@/lib/content/cities";
import { MoneyPageHero, TUITION_HIGHLIGHTS } from "@/components/leads/MoneyPageHero";
import { CommercialSections } from "@/components/content/CommercialSections";
import { getCommercial } from "@/lib/content/depth/commercial";
import { fillFaqs, getPublicPricing } from "@/lib/plans/publicPricing";
import { ParentTestimonials } from "@/components/reviews/ParentTestimonials";
import { ctrCopy, ctrH1, fillCtr } from "@/lib/seo/ctr";

// Fee tables read /admin/plans live; refresh hourly.
export const revalidate = 3600;

const page = coreServicePage;

export async function generateMetadata() {
  return buildMetadata({
    title: page.title,
    description: page.metaDescription,
    path: PATH,
    pricing: await getPublicPricing(),
  });
}

const PATH = "/online-tuition";
const commercial = getCommercial("/online-tuition");
const updated = new Date(`${PAGE_LASTMOD.tuition}T00:00:00Z`).toLocaleDateString("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default async function OnlineTuitionPage() {
  const pricing = await getPublicPricing();
  const faqs = fillFaqs(mergeFaqs(page.faqs, commercial?.faqs ?? [], coreDepth.faqs), pricing);
  return (
    <>
      <JsonLd
        data={servicePageGraph({
          path: "/online-tuition",
          title: fillCtr(ctrCopy(PATH)?.title ?? page.title, pricing, { titleCase: true }),
          description: fillCtr(ctrCopy(PATH)?.description ?? page.metaDescription, pricing),
          serviceName: "Online Tuition, 1-to-1",
          serviceType: "Online tuition",
          dateModified: PAGE_LASTMOD.tuition,
          keywords: keywordsFor(PATH),
          about: ["Online tuition", "One-to-one tutoring", "Home tuition", "CBSE", "ICSE", "IGCSE", "International Baccalaureate"],
          educationalLevel: "Classes 3–12",
          faqs,
        })}
      />
      <JsonLd
        data={howToJsonLd({
          name: "How to start online tuition at Remedial One",
          description: "The five steps from first enquiry to 1-to-1 online tuition sessions with topic-level progress tracking.",
          path: PATH,
          steps: coreDepth.steps.map((s) => `${s.title}: ${s.description}`),
        })}
      />
      <JsonLd
        data={itemListJsonLd({
          name: "Online tuition service pages",
          items: [
            ...serviceSubjects.map((s) => ({ name: s.h1, path: `/online-tuition/${s.slug}` })),
            ...serviceGrades.map((s) => ({ name: s.h1, path: `/online-tuition/${s.slug}` })),
            ...serviceBoards.map((s) => ({ name: s.h1, path: `/online-tuition/${s.slug}` })),
            ...cityPages.map((c) => ({ name: c.h1, path: `/online-tuition/${c.slug}` })),
          ],
        })}
      />

      <MoneyPageHero
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Online Tuition", path: "/online-tuition" },
        ]}
        h1={ctrH1(PATH, page.h1)}
        usp={page.usp}
        intro={page.intro}
        highlights={TUITION_HIGHLIGHTS}
        form={{ pageFamily: "tuition-core" }}
      />

      <AnswerBlock question={coreDepth.answer.question} answer={coreDepth.answer.answer} />

      <Section className="py-10 sm:py-12 lg:py-14">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <FactSheet title="Online tuition at Remedial One, at a glance" facts={coreDepth.glance} />
          <div className="flex flex-col gap-4">
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Online tuition in India, built around one student</h2>
            <p className="text-base leading-relaxed text-ink/80" data-speakable>
              Remedial One offers 1-to-1 online tuition for Classes 3 to 12 across India and abroad. Each student gets a personal online tutor
              matched to their subject and board, and every plan starts from a free learning-gap assessment, so sessions go to the exact topics
              the student needs.
            </p>
            <p className="text-sm text-muted">
              Last updated <time dateTime={PAGE_LASTMOD.tuition}>{updated}</time>
            </p>
          </div>
        </div>
      </Section>

      <Section>
        <FlowDiagram title="How online tuition works at Remedial One" steps={coreDepth.steps} />
        <ComparisonTable
          className="mt-6"
          title={coreDepth.formats.title}
          columns={coreDepth.formats.columns}
          rows={coreDepth.formats.rows}
          caption={coreDepth.formats.caption}
        />
      </Section>

      <Section tone="surface">
        <GapChecklist heading={coreDepth.signs.heading} intro={coreDepth.signs.intro} items={coreDepth.signs.items} eyebrow="When to start" />
      </Section>

      <Section>
        <SectionHeading eyebrow="By stage" title={coreDepth.stages.title} />
        <ComparisonTable
          className="mt-8"
          title="Classes 3–12 at a glance"
          columns={coreDepth.stages.columns}
          rows={coreDepth.stages.rows}
          caption={coreDepth.stages.caption}
        />
      </Section>

      <Section tone="surface">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow="What it covers" title="Every core subject, class and board" />
            <ul className="mt-6 flex flex-col gap-3">
              {page.covers.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-ink sm:text-base">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SectionHeading eyebrow="Why 1-to-1" title="One student, one mentor, one plan" />
            <ul className="mt-6 flex flex-col gap-3">
              {page.whyOneToOne.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-ink sm:text-base">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="By subject" title="Online tuition by subject" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {serviceSubjects.map((s) => (
            <Link key={s.slug} href={`/online-tuition/${s.slug}`}>
              <Card interactive className="h-full">
                <h3 className="text-lg font-semibold text-ink">{s.h1}</h3>
                <p className="mt-2 text-sm text-muted">{s.usp}</p>
              </Card>
            </Link>
          ))}
        </div>
      </Section>

      <Section tone="surface">
        <SectionHeading eyebrow="By class" title="Online tuition by class" />
        <div className="mt-8 flex flex-wrap gap-3">
          {serviceGrades.map((s) => (
            <Button key={s.slug} href={`/online-tuition/${s.slug}`} variant="secondary-outline" size="md">
              Class {s.slug.replace("class-", "")}
            </Button>
          ))}
        </div>
        <div className="mt-10">
          <SectionHeading eyebrow="By board" title="Online tuition by board" />
          <div className="mt-6 flex flex-wrap gap-3">
            {serviceBoards.map((s) => (
              <Button key={s.slug} href={`/online-tuition/${s.slug}`} variant="secondary-outline" size="md">
                {s.h1.replace(" Online Tuition, 1-to-1", "")}
              </Button>
            ))}
          </div>
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="By city" title="Online tuition by city" />
        <div className="mt-8 flex flex-wrap gap-3">
          {cityPages.map((c) => (
            <Button key={c.slug} href={`/online-tuition/${c.slug}`} variant="secondary-outline" size="md">
              {c.name}
            </Button>
          ))}
        </div>
      </Section>

      <Section tone="surface">
        <SectionHeading
          eyebrow="Free student resources"
          title="Learn a concept now — free"
          description="Our /learn library answers the questions students actually search for, from squares and cubes to unit conversions and formulas."
        />
        <div className="mt-8 flex flex-wrap gap-3">
          {learnSubjects.map((s) => (
            <Button key={s.slug} href={`/learn/${s.slug}`} variant="ghost" size="md">
              {s.name} →
            </Button>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Boards" title="Online tuition for every school board" description="Sessions follow the student's own board and textbook. Here's how the main boards differ." />
        <ComparisonTable
          className="mt-8"
          title={BOARD_COMPARISON.title}
          columns={BOARD_COMPARISON.columns}
          rows={BOARD_COMPARISON.rows}
          caption={BOARD_COMPARISON.caption}
        />
      </Section>

      <GuideProse eyebrow="Choosing well" heading={coreDepth.choose.heading} paragraphs={coreDepth.choose.paragraphs} />

      <GuideProse eyebrow="Fees" heading={coreDepth.fees.heading} paragraphs={coreDepth.fees.paragraphs} />

      {commercial ? <CommercialSections path={PATH} content={commercial} /> : null}

      <ParentTestimonials />

      <KeywordCluster path={PATH} topic="online tuition" tone="surface" />

      <Section>
        <SectionHeading eyebrow="FAQ" title="Online tuition: frequently asked questions" />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={faqs} />
        </div>
      </Section>

      <Section tone="ink">
        <div className="flex flex-col items-center gap-5 text-center">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            See exactly where your child stands — free.
          </h2>
          <p className="max-w-lg text-white/70">
            Start with a learning-gap assessment or a free counselling call. No commitment, just clarity.
          </p>
          <Button href="/learning-gap-assessment" variant="primary-lime" size="lg">
            Start a Free Assessment
          </Button>
        </div>
      </Section>
    </>
  );
}
