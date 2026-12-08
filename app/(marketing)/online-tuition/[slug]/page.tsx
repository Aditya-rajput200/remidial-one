import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { JsonLd } from "@/components/ui/JsonLd";
import { buildMetadata, servicePageGraph, SITE_URL } from "@/lib/seo";
import { servicePages, getServicePage, type ServicePage as ServicePageData } from "@/lib/content/onlineTuition";
import { getLearnSubject } from "@/lib/content/learn";
import { cityPages, getCityPage } from "@/lib/content/cities";
import { ctrCopy, ctrH1, fillCtr } from "@/lib/seo/ctr";
import { getDepth, depthCharts } from "@/lib/content/depth";
import { CityTuitionPage } from "@/components/marketing/CityTuitionPage";
import { MoneyPageHero, TUITION_HIGHLIGHTS } from "@/components/leads/MoneyPageHero";
import { ServiceDepth, RelatedLinks, mergeFaqs } from "@/components/content/DepthSections";
import { leadFormContextFor } from "@/lib/leads/pageContext";
import { robotsFor, PAGE_LASTMOD } from "@/lib/seo/inventory";
import { keywordsFor } from "@/lib/seo/keywords";
import { KeywordCluster } from "@/components/content/KeywordCluster";
import { CommercialSections } from "@/components/content/CommercialSections";
import { getCommercial } from "@/lib/content/depth/commercial";
import { fillFaqs, getPublicPricing } from "@/lib/plans/publicPricing";

// Every valid slug is listed below, so anything else is a real HTTP 404.
export const dynamicParams = false;
// Fee tables read /admin/plans live; refresh the static pages hourly.
export const revalidate = 3600;

export function generateStaticParams() {
  return [...servicePages.map((p) => ({ slug: p.slug })), ...cityPages.map((c) => ({ slug: c.slug }))];
}

const ogImageUrl = (slug: string) => `${SITE_URL}/og/tuition/${slug}`;

export async function generateMetadata(props: PageProps<"/online-tuition/[slug]">) {
  const { slug } = await props.params;
  const city = getCityPage(slug);
  const pricing = await getPublicPricing();
  if (city) {
    return buildMetadata({
      pricing,
      title: city.title,
      description: city.metaDescription,
      path: `/online-tuition/${city.slug}`,
      noIndex: !robotsFor(`/online-tuition/${city.slug}`).index,
      image: { url: ogImageUrl(city.slug), alt: city.h1 },
    });
  }
  const page = getServicePage(slug);
  if (!page) return buildMetadata({ title: "Online Tuition", description: "", path: "/online-tuition" });
  const commercial = getCommercial(`/online-tuition/${page.slug}`);
  return buildMetadata({
    pricing,
    title: commercial?.title ?? page.title,
    description: commercial?.metaDescription ?? page.metaDescription,
    path: `/online-tuition/${page.slug}`,
    noIndex: !robotsFor(`/online-tuition/${page.slug}`).index,
    image: { url: ogImageUrl(page.slug), alt: page.h1 },
  });
}

const LEVEL: Record<ServicePageData["kind"], (p: ServicePageData) => string | undefined> = {
  core: () => undefined,
  subject: () => "Classes 3–12",
  grade: (p) => p.navLabel,
  board: () => "Classes 3–12",
};

export default async function ServicePage(props: PageProps<"/online-tuition/[slug]">) {
  const { slug } = await props.params;
  const city = getCityPage(slug);
  if (city) return <CityTuitionPage city={city} />;
  const page = getServicePage(slug);
  if (!page) notFound();

  const path = `/online-tuition/${page.slug}`;
  const depth = getDepth(page.slug);
  const charts = depth ? depthCharts(depth) : [];
  const commercial = getCommercial(path);
  const pricing = await getPublicPricing();
  const faqs = fillFaqs(mergeFaqs(commercial?.faqs ?? [], depth?.faqs ?? [], page.faqs), pricing);
  const copy = ctrCopy(path);
  const h1 = ctrH1(path, commercial?.h1 ?? page.h1);
  const title = fillCtr(copy?.title ?? commercial?.title ?? page.title, pricing, { titleCase: true });
  const description = fillCtr(copy?.description ?? commercial?.metaDescription ?? page.metaDescription, pricing);

  const relatedPages = (page.related ?? [])
    .map((r) => (r === "" ? null : getServicePage(r)))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const learnHubs = (page.learnSubjects ?? [])
    .map((s) => getLearnSubject(s))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const relatedLinks = depth?.keywords.related ?? [];
  const relatedHrefs = new Set(relatedLinks.map((l) => l.href));
  const extraRelatedCards = relatedPages.filter((p) => !relatedHrefs.has(`/online-tuition/${p.slug}`));

  const citations = [
    ...charts.map((c) => ({ name: `CBSE Curriculum ${c.session}: Class ${c.classN} ${c.subjectName}`, url: c.sourceUrl })),
    ...(depth?.examFacts?.sourceUrl ? [{ name: depth.examFacts.sourceLabel ?? depth.examFacts.heading, url: depth.examFacts.sourceUrl }] : []),
  ].filter((c, i, all) => all.findIndex((o) => o.url === c.url) === i);

  return (
    <>
      <JsonLd
        data={servicePageGraph({
          path,
          title,
          description,
          serviceName: h1,
          serviceType: page.primaryKeyword,
          dateModified: PAGE_LASTMOD.tuition,
          keywords: keywordsFor(path),
          about: [page.navLabel, ...charts.map((c) => `Class ${c.classN} ${c.subjectName}`)],
          image: ogImageUrl(page.slug),
          educationalLevel: LEVEL[page.kind](page),
          citations,
          faqs,
        })}
      />

      <MoneyPageHero
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Online Tuition", path: "/online-tuition" },
          { name: page.navLabel, path },
        ]}
        h1={h1}
        usp={page.usp}
        intro={page.intro}
        highlights={TUITION_HIGHLIGHTS}
        form={leadFormContextFor(page)}
        updated={PAGE_LASTMOD.tuition}
      />

      {depth ? <ServiceDepth depth={depth} charts={charts} /> : null}

      {commercial ? <CommercialSections path={path} content={commercial} /> : null}

      <Section tone="surface">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow="What it covers" title="What these sessions cover" />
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
            <SectionHeading eyebrow="Why 1-to-1" title="Why one-on-one wins here" />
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
        {relatedLinks.length > 0 ? <RelatedLinks links={relatedLinks} /> : null}

        {extraRelatedCards.length > 0 ? (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {extraRelatedCards.map((p) => (
              <Link key={p.slug} href={`/online-tuition/${p.slug}`}>
                <Card interactive className="h-full">
                  <h3 className="text-base font-semibold text-ink">{p.h1}</h3>
                  <p className="mt-2 text-sm text-muted">{p.usp}</p>
                </Card>
              </Link>
            ))}
          </div>
        ) : null}

        {learnHubs.length > 0 ? (
          <div className="mt-10">
            <h2 className="text-lg font-semibold text-ink">Free explainers in our Learn library</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {learnHubs.map((s) => (
                <Button key={s.slug} href={`/learn/${s.slug}`} variant="ghost" size="md">
                  {s.name} concepts →
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </Section>

      <KeywordCluster path={path} topic={page.primaryKeyword} />

      <Section tone="surface">
        <SectionHeading eyebrow="FAQ" title={`Questions about ${page.h1.replace(/, 1-to-1$/, "").toLowerCase()}`} />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={faqs} />
        </div>
      </Section>

      <Section tone="ink">
        <div className="flex flex-col items-center gap-5 text-center">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Find the exact gaps first. Then fix them, one-to-one.
          </h2>
          <p className="max-w-lg text-white/70">The learning-gap assessment is free and there&apos;s no commitment.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button href="#lead-form" variant="primary-lime" size="lg">
              Get a Free Gap Assessment
            </Button>
            <Button href="/learning-gap-assessment" variant="secondary-outline" size="lg" className="border-white/20 text-white hover:border-white/40">
              How the assessment works
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
