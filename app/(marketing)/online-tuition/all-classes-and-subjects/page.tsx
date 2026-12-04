import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { JsonLd } from "@/components/ui/JsonLd";
import { buildMetadata, breadcrumbJsonLd, itemListJsonLd } from "@/lib/seo";
import { serviceSubjects, serviceGrades, serviceBoards } from "@/lib/content/onlineTuition";
import { cityPages } from "@/lib/content/cities";
import { robotsFor } from "@/lib/seo/inventory";
import { KeywordCluster } from "@/components/content/KeywordCluster";

// The crawlable HTML index for the whole tuition family (plan §15: "each page
// family should have a crawlable HTML index page"). Plain links, grouped by
// dimension — no client JS — so every tuition page is one click from here and
// two from the homepage. Pages the quality gate holds back are not linked.
const PATH = "/online-tuition/all-classes-and-subjects";

export const metadata = buildMetadata({
  title: "Online Tuition for Every Class, Subject, Board and City",
  description:
    "Every Remedial One online tuition page in one place — by class, subject, board and city. 1-to-1, assessment-led tuition for Classes 3–12.",
  path: PATH,
});

const groups = [
  { heading: "By class", items: serviceGrades.map((p) => ({ label: p.navLabel, title: p.h1, path: `/online-tuition/${p.slug}` })) },
  { heading: "By subject", items: serviceSubjects.map((p) => ({ label: p.navLabel, title: p.h1, path: `/online-tuition/${p.slug}` })) },
  { heading: "By board", items: serviceBoards.map((p) => ({ label: p.navLabel, title: p.h1, path: `/online-tuition/${p.slug}` })) },
  { heading: "By city", items: cityPages.map((c) => ({ label: c.name, title: c.h1, path: `/online-tuition/${c.slug}` })) },
].map((g) => ({ ...g, items: g.items.filter((i) => robotsFor(i.path).index) }));

export default function AllClassesAndSubjectsPage() {
  const all = groups.flatMap((g) => g.items);
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Online Tuition", path: "/online-tuition" },
          { name: "All classes and subjects", path: PATH },
        ])}
      />
      <JsonLd data={itemListJsonLd({ name: "Online tuition pages", items: all.map((i) => ({ name: i.title, path: i.path })) })} />

      <Section className="pb-8 pt-10 sm:pt-14">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Online Tuition", path: "/online-tuition" },
            { name: "All classes and subjects", path: PATH },
          ]}
        />
        <div className="mt-6 max-w-2xl">
          <SectionHeading
            as="h1"
            eyebrow="Online tuition"
            title="Online tuition for every class, subject, board and city"
            description="Every Remedial One tuition page in one place. All tuition is one-to-one and starts with a free learning-gap assessment — pick the page closest to what your child needs."
          />
        </div>
      </Section>

      <Section tone="surface" className="pt-10">
        <div className="grid gap-10 md:grid-cols-2">
          {groups.map((g) => (
            <nav key={g.heading} aria-label={`Online tuition ${g.heading}`}>
              <h2 className="text-lg font-semibold text-ink">{g.heading}</h2>
              <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {g.items.map((i) => (
                  <li key={i.path}>
                    <Link
                      href={i.path}
                      className="block rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:border-ink/30"
                    >
                      {i.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </Section>
      <KeywordCluster path="/online-tuition/all-classes-and-subjects" topic="online tuition by class, subject and board" />

    </>
  );
}
