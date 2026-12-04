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
import { FactSheet, FlowDiagram } from "@/components/content/Charts";

export function CityTuitionPage({ city }: { city: CityPage }) {
  const path = `/online-tuition/${city.slug}`;
  const local = cityDepth[city.slug];
  // Keep only the city FAQs with city-specific answers; the generic ones are on /online-tuition.
  const faqs = mergeFaqs(local?.faqs ?? [], local ? city.faqs.slice(2) : city.faqs);

  return (
    <>
      <JsonLd
        data={servicePageGraph({
          path,
          title: city.title,
          description: city.metaDescription,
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

      <Section tone="surface">
        <p className="max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Sessions are live and online, so they work the same anywhere in {city.name}, including {city.localities.join(", ")}.
          For fees, which depend on class, board, subject and sessions per week, book a{" "}
          <Link href="/book-counselling" className="font-medium text-ink underline underline-offset-2">
            free counselling call
          </Link>{" "}
          for an exact quote.
        </p>
      </Section>

      {local ? (
        <Section>
          <RelatedLinks title={`Related pages for ${city.name} students`} links={local.keywords.related} />
        </Section>
      ) : null}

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
