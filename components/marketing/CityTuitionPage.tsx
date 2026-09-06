import Link from "next/link";
import { Check, MapPin } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { StepsList } from "@/components/ui/StepsList";
import { TransformationCompare } from "@/components/ui/TransformationCompare";
import { JsonLd } from "@/components/ui/JsonLd";
import { serviceJsonLd, courseJsonLd, faqJsonLd } from "@/lib/seo";
import { serviceSubjects, serviceGrades, serviceBoards } from "@/lib/content/onlineTuition";
import type { CityPage } from "@/lib/content/cities";

const HOW_IT_WORKS_STEPS = [
  {
    title: "Share your requirement",
    description: "Tell us the subject, class and board — CBSE, ICSE, IGCSE, IB or State.",
  },
  {
    title: "Take a free assessment",
    description: "A topic-level learning-gap assessment shows exactly where the student stands.",
  },
  {
    title: "Get matched with a mentor",
    description: "One mentor, chosen for the subject and the student — not the nearest available tutor.",
  },
  {
    title: "Learn 1-to-1, paced to you",
    description: "Sessions target the gaps the assessment found, at the student's own pace.",
  },
];

export function CityTuitionPage({ city }: { city: CityPage }) {
  const path = `/online-tuition/${city.slug}`;

  return (
    <>
      <JsonLd
        data={serviceJsonLd({
          name: city.h1,
          description: city.metaDescription,
          path,
          areaServed: city.name,
        })}
      />
      <JsonLd data={courseJsonLd({ name: city.h1, description: city.metaDescription, path })} />
      <JsonLd data={faqJsonLd(city.faqs)} />

      <Section className="pb-10 pt-10 sm:pt-14">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Online Tuition", path: "/online-tuition" },
            { name: city.name, path },
          ]}
        />
        <div className="mt-6 flex max-w-2xl flex-col gap-5">
          <Badge tone="lime" className="w-fit">
            <MapPin className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            {city.name}
          </Badge>
          <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">{city.h1}</h1>
          <p className="text-lg font-medium text-ink">{city.usp}</p>
          <p className="text-lg leading-relaxed text-muted">{city.intro}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button href="/learning-gap-assessment" variant="primary-lime" size="lg">
              Start a Free Assessment
            </Button>
            <Button href="/mentors" variant="secondary-outline" size="lg">
              Find a Tutor
            </Button>
          </div>
        </div>
      </Section>

      {/* Subjects we cover */}
      <Section tone="surface">
        <SectionHeading eyebrow="Subjects we cover" title={`Subjects available for online tuition in ${city.name}`} />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {serviceSubjects.map((s) => (
            <Link key={s.slug} href={`/online-tuition/${s.slug}`}>
              <Card interactive className="h-full">
                <h3 className="text-base font-semibold text-ink">{s.navLabel}</h3>
                <p className="mt-2 text-sm text-muted">{s.usp}</p>
              </Card>
            </Link>
          ))}
        </div>
      </Section>

      {/* Boards + classes */}
      <Section>
        <SectionHeading eyebrow="Boards" title={`CBSE, ICSE and State Boards in ${city.name}`} />
        <div className="mt-6 flex flex-wrap gap-3">
          {serviceBoards.map((b) => (
            <Button key={b.slug} href={`/online-tuition/${b.slug}`} variant="secondary-outline" size="md">
              {b.navLabel}
            </Button>
          ))}
        </div>
        <div className="mt-12">
          <SectionHeading eyebrow="Classes" title="Classes we cover" />
          <div className="mt-6 flex flex-wrap gap-3">
            {serviceGrades.map((g) => (
              <Button key={g.slug} href={`/online-tuition/${g.slug}`} variant="secondary-outline" size="md">
                {g.navLabel}
              </Button>
            ))}
          </div>
        </div>
      </Section>

      {/* How it works */}
      <Section tone="surface">
        <SectionHeading eyebrow="How it works" title="How online tuition works" align="center" />
        <div className="mt-10">
          <StepsList steps={HOW_IT_WORKS_STEPS} />
        </div>
      </Section>

      {/* Why parents choose */}
      <Section>
        <SectionHeading eyebrow="Why parents choose us" title={`Why parents in ${city.name} choose online tuition`} />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {city.whyChoose.map((item) => (
            <li key={item} className="flex items-start gap-3 rounded-2xl border border-border bg-white p-5 text-sm text-ink sm:text-base">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-ink" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </Section>

      {/* Online vs home tuition */}
      <Section tone="surface">
        <SectionHeading
          eyebrow="Online vs home tuition"
          title={`Online vs Home Tuition in ${city.name}`}
          description="Both can work. Here's the practical difference."
        />
        <TransformationCompare
          className="mt-12"
          leftLabel={`Home Tuition in ${city.name}`}
          rightLabel="Online with Remedial One"
          traditional={city.homePoints}
          remedial={city.onlinePoints}
        />
      </Section>

      {/* Cost */}
      <Section>
        <SectionHeading eyebrow="Cost" title={`How much does online tuition cost in ${city.name}?`} />
        <div className="mt-6 max-w-3xl">
          <p className="text-base leading-relaxed text-muted sm:text-lg">{city.costInfo}</p>
          <div className="mt-6">
            <Button href="/book-counselling" variant="primary-black" size="lg">
              Get a Free Quote
            </Button>
          </div>
        </div>
      </Section>

      {/* How to choose */}
      <Section tone="surface">
        <SectionHeading eyebrow="How to choose" title="How to choose an online tutor" />
        <ul className="mt-8 flex flex-col gap-3">
          {city.howToChoose.map((item) => (
            <li key={item} className="flex items-start gap-3 text-sm text-ink sm:text-base">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-ink" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </Section>

      {/* Localities served */}
      <Section>
        <SectionHeading
          eyebrow="Areas we serve"
          title={`Online tuition across ${city.name}`}
          description={`Online tuition works the same wherever a student is connected — including ${city.localities.join(", ")}, and anywhere else in or around ${city.name}.`}
        />
      </Section>

      {/* FAQ */}
      <Section tone="surface">
        <SectionHeading eyebrow="FAQ" title={`Questions about online tuition in ${city.name}`} />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={city.faqs} />
        </div>
      </Section>

      <Section tone="ink">
        <div className="flex flex-col items-center gap-5 text-center">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Find the right online tutor in {city.name}.
          </h2>
          <Button href="/mentors" variant="primary-lime" size="lg">
            Find a Tutor
          </Button>
        </div>
      </Section>
    </>
  );
}
