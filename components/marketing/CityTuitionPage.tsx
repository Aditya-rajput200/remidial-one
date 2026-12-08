import Link from "next/link";
import { MapPin } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { JsonLd } from "@/components/ui/JsonLd";
import { servicePageGraph, SITE_URL } from "@/lib/seo";
import { serviceSubjects, serviceGrades, serviceBoards } from "@/lib/content/onlineTuition";
import type { CityPage } from "@/lib/content/cities";
import { cityDepth } from "@/lib/content/depth";
import { PAGE_LASTMOD } from "@/lib/seo/inventory";
import { keywordsFor } from "@/lib/seo/keywords";
import { KeywordCluster } from "@/components/content/KeywordCluster";
import { MoneyPageHero, TUITION_HIGHLIGHTS } from "@/components/leads/MoneyPageHero";
import { AnswerBlock, GapChecklist, GuideProse, RelatedLinks, mergeFaqs } from "@/components/content/DepthSections";
import { ComparisonTable, FactSheet, FlowDiagram } from "@/components/content/Charts";
import { CommercialSections } from "@/components/content/CommercialSections";
import { getCommercial } from "@/lib/content/depth/commercial";
import { fillFaqs, getPublicPricing } from "@/lib/plans/publicPricing";
import { ParentTestimonials } from "@/components/reviews/ParentTestimonials";
import { fillCtr } from "@/lib/seo/ctr";

export async function CityTuitionPage({ city }: { city: CityPage }) {
  const path = `/online-tuition/${city.slug}`;
  const local = cityDepth[city.slug];
  const commercial = getCommercial(path);
  const pricing = await getPublicPricing();
  // Keep only the city FAQs with city-specific answers; the generic ones are on /online-tuition.
  const faqs = fillFaqs(mergeFaqs(local?.faqs ?? [], local ? city.faqs.slice(2) : city.faqs, commercial?.faqs ?? []), pricing);

  return (
    <>
      <JsonLd
        data={servicePageGraph({
          path,
          title: fillCtr(city.title, pricing, { titleCase: true }),
          description: fillCtr(city.metaDescription, pricing),
          serviceName: city.h1,
          serviceType: city.primaryKeyword,
          dateModified: PAGE_LASTMOD.cities,
          keywords: keywordsFor(path),
          about: [`Online tuition in ${city.name}`, ...(local ? [`School education in ${local.state}`] : [])],
          image: `${SITE_URL}/og/tuition/${city.slug}`,
          areaServed: { type: "City", name: city.name, state: local?.state },
          educationalLevel: "Classes 3–12",
          citations: local?.sources.map((s) => ({ name: s.label, url: s.url })),
          faqs,
        })}
      />

      <MoneyPageHero
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Online Tuition", path: "/online-tuition" },
          { name: city.name, path },
        ]}
        eyebrow={
          <Badge tone="lime" className="w-fit">
            <MapPin className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            {city.name}
          </Badge>
        }
        h1={city.h1}
        usp={city.usp}
        intro={city.intro}
        highlights={TUITION_HIGHLIGHTS}
        form={{
          pageFamily: "tuition-city",
          heading: `Free learning-gap assessment in ${city.name}`,
          subheading: "Sessions are live online, so there's no travel. Tell us the class and subject and a counsellor will WhatsApp you.",
        }}
        updated={PAGE_LASTMOD.cities}
      />

      {local ? (
        <>
          <AnswerBlock question={local.answer.question} answer={local.answer.answer} />

          <Section id="local-education">
            <SectionHeading
              eyebrow={`School education in ${local.state}`}
              title={`Boards, exams and entrance tests for ${city.name} students`}
              description={`The facts that shape how tuition is planned for a ${city.name} student: which board, which exams, and what comes after Class 12.`}
            />
            <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
              <FactSheet
                title={`${city.name} at a glance`}
                facts={local.facts}
                caption="Official board and exam-authority websites are the authority for current rules and dates."
              />
              <FlowDiagram
                title={`The exam path for a ${city.name} student`}
                caption="Class 10 board, Class 12 board, then the entrance exam for the student's chosen course."
                steps={local.examPath.map((step, i) => ({
                  title: step,
                  description: ["Secondary board exam", "Senior-secondary board exam", "Entrance exams and admissions"][i] ?? "",
                }))}
                vertical
              />
            </div>
            <div className="mt-8">
              <p className="text-sm font-medium text-ink">Official sources:</p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {local.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-muted underline underline-offset-2 hover:text-ink">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </Section>

          <Section tone="surface">
            <GapChecklist eyebrow={`What ${city.name} students need`} heading={local.localGaps.heading} intro={local.localGaps.intro} items={local.localGaps.items} />
          </Section>
        </>
      ) : null}

      {/* Classes, stage by stage */}
      <Section>
        <SectionHeading
          eyebrow="Classes 3–12"
          title={`Online tuition classes in ${city.name}, stage by stage`}
          description="Each stage needs something different from a tutor. Sessions start from a learning-gap assessment, so the plan fits the student rather than the class average."
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {city.classBands.map((b) => (
            <li key={b.title} className="flex flex-col rounded-2xl border border-border bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-lime-deep">{b.classes}</p>
              <h3 className="mt-1.5 text-base font-semibold text-ink">{b.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{b.detail}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
                {b.links.map((l) => (
                  <Link key={l.href} href={l.href} className="text-sm font-medium text-ink underline underline-offset-2">
                    {l.label} online tuition
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* Subjects we cover */}
      <Section>
        <SectionHeading eyebrow="Subjects we cover" title={`Subjects available for online tuition in ${city.name}`} />
        <div className="mt-8 flex flex-wrap gap-3">
          {serviceSubjects.map((s) => (
            <Button key={s.slug} href={`/online-tuition/${s.slug}`} variant="secondary-outline" size="md">
              {s.navLabel}
            </Button>
          ))}
        </div>
        <div className="mt-12 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="text-lg font-semibold text-ink">Boards</h3>
            <div className="mt-4 flex flex-wrap gap-3">
              {serviceBoards.map((b) => (
                <Button key={b.slug} href={`/online-tuition/${b.slug}`} variant="secondary-outline" size="md">
                  {b.navLabel}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-ink">Classes</h3>
            <div className="mt-4 flex flex-wrap gap-3">
              {serviceGrades.map((g) => (
                <Button key={g.slug} href={`/online-tuition/${g.slug}`} variant="secondary-outline" size="md">
                  {g.navLabel}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {local ? <GuideProse eyebrow={`For ${city.name} families`} heading={local.guide.heading} paragraphs={local.guide.paragraphs} /> : null}

      {/* Home tutor vs online */}
      <Section tone="surface">
        <SectionHeading
          eyebrow="Home tuition or online?"
          title={`Home tutor vs online 1-to-1 tuition in ${city.name}`}
          description="Both can work. The practical differences, so you can choose what suits your child."
        />
        <ComparisonTable
          className="mt-8"
          title={`Home tuition vs online tuition in ${city.name}`}
          columns={["Home tutor", "Online 1-to-1 (Remedial One)"]}
          rows={city.comparison.map((r) => ({ label: r.label, cells: [r.home, r.online] }))}
        />
      </Section>

      {/* Areas */}
      <Section id="areas">
        <SectionHeading
          eyebrow="Areas we teach"
          title={`Online tuition across ${city.name}`}
          description={`Classes are live online, so a student anywhere in ${city.name} gets the same mentor and the same session. There is no tuition centre and no home visit.`}
        />
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {city.areas.map((a) => (
            <div key={a.zone} className="rounded-2xl border border-border bg-white p-5">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink sm:text-base">
                <MapPin className="h-4 w-4 text-lime-deep" aria-hidden />
                {a.zone}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{a.places.join(", ")}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Fees are per hour and depend on the class, with no travel charge. See the{" "}
          <Link href="#fees" className="font-medium text-ink underline underline-offset-2">
            fee table
          </Link>
          , or book a{" "}
          <Link href="/book-counselling" className="font-medium text-ink underline underline-offset-2">
            free counselling call
          </Link>{" "}
          to plan the right number of hours.
        </p>
      </Section>

      <CommercialSections path={path} content={commercial ?? { keywords: [], sections: [], vetting: true, enrol: true, faqs: [], fees: { from: 3, to: 12, heading: `Online tuition fees in ${city.name}`, intro: "The same published hourly fee applies in every city, with no travel charges." } }} />

      {local ? (
        <Section>
          <RelatedLinks title={`Related pages for ${city.name} students`} links={local.keywords.related} />
        </Section>
      ) : null}

      <ParentTestimonials title={`What parents say about Remedial One`} />

      <KeywordCluster path={path} topic={`online tuition in ${city.name}`} />

      {/* FAQ */}
      <Section tone="surface">
        <SectionHeading eyebrow="FAQ" title={`Questions about online tuition in ${city.name}`} />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={faqs} />
        </div>
      </Section>

      <Section tone="ink">
        <div className="flex flex-col items-center gap-5 text-center">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Find the right online tutor in {city.name}.
          </h2>
          <Button href="#lead-form" variant="primary-lime" size="lg">
            Get a Free Gap Assessment
          </Button>
        </div>
      </Section>
    </>
  );
}
