import Link from "next/link";
import {
  Search,
  ClipboardList,
  TrendingUp,
  Check,
  X as XIcon,
  AlertCircle,
  BookOpen,
  Repeat,
  MessageSquareWarning,
  Clock3,
} from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { JsonLd } from "@/components/ui/JsonLd";
import { StepsList } from "@/components/ui/StepsList";
import { MoneyPageHero } from "@/components/leads/MoneyPageHero";
import { generalFaqs } from "@/lib/content/faqs";
import { buildMetadata, servicePageGraph } from "@/lib/seo";
import { remedialDepth } from "@/lib/content/depth/remedial";
import { PAGE_LASTMOD } from "@/lib/seo/inventory";
import { ctrCopy, ctrH1, fillCtr } from "@/lib/seo/ctr";
import { AnswerBlock, GuideProse, RelatedLinks, mergeFaqs } from "@/components/content/DepthSections";
import { ComparisonTable, FlowDiagram, WeightageChart } from "@/components/content/Charts";
import { curriculumFor, type CurriculumEntry } from "@/lib/content/curriculum";
import { KeywordCluster } from "@/components/content/KeywordCluster";
import { CommercialSections } from "@/components/content/CommercialSections";
import { getCommercial } from "@/lib/content/depth/commercial";
import { fillFaqs, getPublicPricing } from "@/lib/plans/publicPricing";

// Fee tables read /admin/plans live; refresh hourly.
export const revalidate = 3600;
const commercial = getCommercial("/remedial-classes");
import { keywordsFor } from "@/lib/seo/keywords";

export async function generateMetadata() {
  return buildMetadata({
    title: "Remedial Classes Online — Personalized 1-to-1 Remedial Teaching",
    description:
      "Remedial classes with Remedial One start with a learning gap assessment, then pair your child with a 1-to-1 mentor for focused remedial teaching — online, from anywhere.",
    path: "/remedial-classes",
    pricing: await getPublicPricing(),
  });
}

const signs = [
  {
    icon: Repeat,
    title: "The same mistakes keep coming back",
    description: "A student keeps getting a type of question wrong even after it's explained — usually a sign the concept underneath was never fully understood, not just forgotten.",
  },
  {
    icon: AlertCircle,
    title: "Grades don't match effort",
    description: "Hours of studying producing inconsistent results is a common signal of a specific, hidden learning gap rather than a lack of effort.",
  },
  {
    icon: MessageSquareWarning,
    title: "Avoiding a subject or topic",
    description: "Reluctance to start homework in one subject, or going quiet when a certain topic comes up, often points to a concept the student never got comfortable with.",
  },
  {
    icon: Clock3,
    title: "Falling behind after time away",
    description: "A gap after illness, a school transfer, or a missed unit can compound quietly — each new chapter builds on the one the student never fully caught up on.",
  },
];

const process = [
  {
    icon: Search,
    title: "Assess, don't assume",
    description: "A chapter- and topic-level learning gap assessment shows exactly which concepts need remedial attention, instead of guessing which chapter to re-teach.",
  },
  {
    icon: ClipboardList,
    title: "Match a mentor to the gap",
    description: "A qualified 1-to-1 mentor reviews the assessment and builds sessions around the specific concepts that need remedial teaching — not the whole syllabus again.",
  },
  {
    icon: TrendingUp,
    title: "Track the gap closing",
    description: "Chapter and topic-level progress updates after every session, so you can see the specific gap narrowing, not just wait for the next report card.",
  },
];

const comparisonGeneric = [
  "Repeats the whole chapter or subject",
  "Same pace and material as a group batch",
  "No clear way to see which concept was the problem",
  "Extra classes added on top of an already full schedule",
];

const comparisonRemedial = [
  "Targets the exact concept behind the gap",
  "Paced to how this student learns, 1-to-1",
  "Starts from an assessment, not a guess",
  "One focused mentor, session by session",
];

const remedialFaqs = [
  {
    question: "What is remedial teaching, exactly?",
    answer:
      "Remedial teaching is focused instruction aimed at a specific concept or skill a student hasn't fully grasped — a learning gap — rather than a general repeat of an entire subject or chapter. It's diagnostic first, then targeted.",
  },
  {
    question: "Does 'remedial' mean my child is behind or weak?",
    answer:
      "No. A learning gap is normal and specific — it can happen to a strong student in one topic within a subject they're otherwise good at. Remedial teaching just means finding that exact concept and closing it, not labeling the student.",
  },
  {
    question: "How are remedial classes on Remedial One different from a regular tuition class?",
    answer:
      "Regular tuition often follows a fixed syllabus at a group pace. Remedial classes on Remedial One start with a learning gap assessment, then a mentor builds 1-to-1 sessions specifically around the concepts that assessment surfaces.",
  },
  {
    question: "Are these remedial classes held online?",
    answer:
      "Yes. Every remedial session happens 1-to-1 in a dedicated online learning room, so a student can get focused remedial teaching from a qualified mentor from anywhere, without needing a class 'near me.'",
  },
];

const priorityCharts = remedialDepth.priorities.charts
  .map(([subject, classN]) => curriculumFor(subject, classN))
  .filter((c): c is CurriculumEntry => Boolean(c));

export default async function RemedialClassesPage() {
  const pricing = await getPublicPricing();
  const faqs = fillFaqs(mergeFaqs(remedialDepth.faqs, commercial?.faqs ?? [], remedialFaqs, generalFaqs.slice(0, 2)), pricing);
  return (
    <>
      <JsonLd
        data={servicePageGraph({
          path: "/remedial-classes",
          title: fillCtr(ctrCopy("/remedial-classes")?.title ?? "Remedial Classes Online", pricing, { titleCase: true }),
          description: fillCtr(ctrCopy("/remedial-classes")?.description ?? "", pricing),
          serviceName: "Remedial Classes and 1-to-1 Remedial Teaching",
          serviceType: "Remedial classes",
          dateModified: PAGE_LASTMOD.remedial,
          keywords: keywordsFor("/remedial-classes"),
          about: ["Remedial teaching", "Learning gaps"],
          educationalLevel: "Classes 3–12",
          faqs,
        })}
      />

      {/* AEO: the hero answers "what are remedial classes?" directly before any
          pitch, then offers the inline form so a parent can act without leaving. */}
      <MoneyPageHero
        breadcrumbs={[{ name: "Home", path: "/" }, { name: "Remedial Classes", path: "/remedial-classes" }]}
        h1={ctrH1("/remedial-classes", "Remedial Classes Built Around One Student's Actual Gaps")}
        updated={PAGE_LASTMOD.remedial}
        usp="Remedial classes are targeted lessons that help a student catch up on the specific concepts they missed or never fully understood — instead of re-teaching a whole subject."
        intro="At Remedial One they start with a topic-level learning-gap assessment. A 1-to-1 mentor then works through the exact concepts the assessment flags, in the order they build on each other, online and at the student's pace."
        highlights={[
          "For students who are falling behind, have weak foundations, or missed part of the syllabus",
          "Starts with an assessment, so time goes to the gaps that are actually there",
          "One mentor, one student — never a batch",
        ]}
        form={{
          pageFamily: "remedial",
          need: "remedial help catching up",
          heading: "Free learning-gap assessment",
          subheading: "Tell us the class and subject your child is struggling with. A counsellor will WhatsApp you to set up the assessment.",
        }}
      />

      <AnswerBlock question={remedialDepth.answer.question} answer={remedialDepth.answer.answer} />

      <Section>
        <FlowDiagram title={remedialDepth.cycle.title} caption={remedialDepth.cycle.caption} steps={remedialDepth.cycle.steps} />
      </Section>

      <Section tone="surface">
        <SectionHeading
          eyebrow="Signs to Look For"
          title="How to tell a learning gap needs remedial attention."
          description="Learning gaps rarely announce themselves as a single bad test score. A few patterns are worth watching for."
        />
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {signs.map((sign) => (
            <div key={sign.title} className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime-soft text-ink">
                <sign.icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </div>
              <h3 className="text-base font-semibold text-ink">{sign.title}</h3>
              <p className="text-sm leading-relaxed text-muted">{sign.description}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading
          eyebrow="How It Works"
          title="Remedial teaching, assessment-led."
          description="Three steps from 'something isn't clicking' to a visible, closing gap."
        />
        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {process.map((step) => (
            <div key={step.title} className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-lime">
                <step.icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </div>
              <h3 className="text-base font-semibold text-ink">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted">{step.description}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link href="/learning-gap-assessment" className="text-sm font-semibold text-ink underline underline-offset-4">
            Read more about how the learning gap assessment works
          </Link>
        </div>
      </Section>

      <Section tone="surface">
        <SectionHeading
          eyebrow="Remedial Classes vs. Generic Extra Classes"
          title="More classes isn't always the fix. The right class is."
        />
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-white p-8">
            <h3 className="mb-6 text-sm font-semibold uppercase tracking-wide text-muted">
              Generic extra classes
            </h3>
            <ul className="flex flex-col gap-4">
              {comparisonGeneric.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-muted">
                  <XIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-2" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-ink bg-ink p-8">
            <h3 className="mb-6 text-sm font-semibold uppercase tracking-wide text-lime">
              Remedial One
            </h3>
            <ul className="flex flex-col gap-4">
              {comparisonRemedial.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-white">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section>
        <ComparisonTable
          title={remedialDepth.comparison.title}
          columns={remedialDepth.comparison.columns}
          rows={remedialDepth.comparison.rows}
          caption={remedialDepth.comparison.caption}
        />
      </Section>

      <Section tone="surface">
        <SectionHeading eyebrow="By subject" title={remedialDepth.bySubject.heading} description={remedialDepth.bySubject.intro} />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {remedialDepth.bySubject.items.map((item) => (
            <li key={item.subject} className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5">
              <h3 className="text-base font-semibold text-ink">{item.subject}</h3>
              <p className="text-sm leading-relaxed text-muted">{item.gap}</p>
              <Link href={item.href} className="mt-auto pt-1 text-sm font-semibold text-ink underline underline-offset-4">
                {item.subject} tuition, 1-to-1
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <SectionHeading eyebrow="Prioritising" title={remedialDepth.priorities.heading} description={remedialDepth.priorities.intro} />
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {priorityCharts.map((c) => (
            <WeightageChart key={`${c.subject}-${c.classN}`} entry={c} />
          ))}
        </div>
      </Section>

      <GuideProse eyebrow="Catching up" heading={remedialDepth.catchUp.heading} paragraphs={remedialDepth.catchUp.paragraphs} />

      <Section>
        <SectionHeading
          eyebrow="Who It's For"
          title="Remedial teaching across classes 3–12 and every core subject."
          description="Remedial classes work the same way whether the gap is in one chapter of one subject or spread across a term — the assessment finds it, the mentor closes it."
        />
        <div className="mt-10">
          <StepsList
            steps={[
              { title: "Take the assessment", description: "A short, topic-level assessment for the subject in question." },
              { title: "Get matched", description: "A mentor reviews the results and plans the first session around them." },
              { title: "Learn 1-to-1", description: "Focused remedial sessions in a dedicated online room, on your schedule." },
              { title: "See the gap close", description: "Progress tracked at the chapter and topic level, session over session." },
            ]}
          />
        </div>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button href="/classes" variant="secondary-outline" size="lg">
            Browse by Class
          </Button>
          <Button href="/one-to-one-tuition#subjects" variant="secondary-outline" size="lg">
            Browse Subjects
          </Button>
        </div>
      </Section>

      {commercial ? <CommercialSections path="/remedial-classes" content={commercial} /> : null}

      <Section>
        <RelatedLinks title="Related pages" links={remedialDepth.related} />
      </Section>

      <Section tone="surface">
        <SectionHeading eyebrow="FAQ" title="Questions about remedial classes" />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={faqs} />
        </div>
      </Section>

      <KeywordCluster path="/remedial-classes" topic="remedial classes" />

      <Section tone="ink">
        <div className="flex flex-col items-center gap-5 text-center">
          <BookOpen className="h-8 w-8 text-lime" aria-hidden />
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Find the gap. Close the gap. One mentor at a time.
          </h2>
          <div className="flex flex-wrap justify-center gap-3">
            <Button href="#lead-form" variant="primary-lime" size="lg">
              Get a Free Gap Assessment
            </Button>
            <Button
              href="/book-counselling"
              variant="secondary-outline"
              size="lg"
              className="border-white/20 text-white hover:border-white/40"
            >
              Book Free Counselling
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
