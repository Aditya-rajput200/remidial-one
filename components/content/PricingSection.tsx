import { Check } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { JsonLd } from "@/components/ui/JsonLd";
import { ComparisonTable } from "@/components/content/Charts";
import { getPublicPricing, type PublicPlan } from "@/lib/plans/publicPricing";
import { classGroupLabel, formatRate, type PlanFee } from "@/lib/plans/shared";
import { formatMinorAmount } from "@/lib/demo-bookings/pricing";
import { ORGANIZATION_ID, SITE_URL } from "@/lib/seo";

// Live fee table for tuition pages. Figures come from /admin/plans (Plan A /
// Plan A+) and the demo price from Admin → Settings, never from source, so the
// page can't drift from what counsellors quote. Monthly figures are plain
// arithmetic (hourly rate × hours) and say so.

const MONTHLY_HOURS = [8, 12] as const; // 2 or 3 one-hour sessions a week

function overlaps(fee: Pick<PlanFee, "gradeFrom" | "gradeTo">, from: number, to: number) {
  return fee.gradeFrom <= to && fee.gradeTo >= from;
}

function monthly(fee: PlanFee, hours: number): string {
  const low = formatMinorAmount(fee.rateMinor * hours, fee.currency);
  return fee.rateMaxMinor && fee.rateMaxMinor !== fee.rateMinor ? `${low}–${formatMinorAmount(fee.rateMaxMinor * hours, fee.currency)}` : low;
}

function offerCatalog(plans: PublicPlan[], from: number, to: number, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    "@id": `${SITE_URL}${path}#fees`,
    name: `Remedial One online tuition fees, Classes ${from}–${to}`,
    itemListElement: plans.flatMap((p) =>
      p.fees
        .filter((f) => overlaps(f, from, to))
        .map((f) => ({
          "@type": "Offer",
          name: `${p.name} — ${classGroupLabel(f)} one-to-one online tuition`,
          url: `${SITE_URL}${path}#fees`,
          seller: { "@id": ORGANIZATION_ID },
          availability: "https://schema.org/InStock",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            priceCurrency: f.currency,
            ...(f.rateMaxMinor && f.rateMaxMinor !== f.rateMinor
              ? { minPrice: f.rateMinor / 100, maxPrice: f.rateMaxMinor / 100 }
              : { price: f.rateMinor / 100 }),
            unitCode: "HUR",
            unitText: "per hour",
          },
          itemOffered: {
            "@type": "Service",
            name: `One-to-one online tuition (${classGroupLabel(f)})`,
            provider: { "@id": ORGANIZATION_ID },
          },
        })),
    ),
  };
}

export async function PricingSection({
  path,
  from = 3,
  to = 12,
  heading,
  intro,
  eyebrow = "Fees",
  tone = "surface",
}: {
  path: string;
  from?: number;
  to?: number;
  heading: string;
  intro?: string;
  eyebrow?: string;
  tone?: "white" | "surface";
}) {
  const pricing = await getPublicPricing();
  if (!pricing) return null;
  const plans = pricing.plans.filter((p) => p.fees.some((f) => overlaps(f, from, to)));
  if (plans.length === 0) return null;

  // One row per class group that any plan prices in this range.
  const groups = [
    ...new Map(
      plans
        .flatMap((p) => p.fees)
        .filter((f) => overlaps(f, from, to))
        .map((f) => [`${f.gradeFrom}-${f.gradeTo}`, f] as const),
    ).values(),
  ].sort((a, b) => a.gradeFrom - b.gradeFrom);
  const feeOf = (p: PublicPlan, g: PlanFee) => p.fees.find((f) => f.gradeFrom === g.gradeFrom && f.gradeTo === g.gradeTo);

  const rateRows = groups.map((g) => ({
    label: `${classGroupLabel(g)}${g.stageLabel ? ` (${g.stageLabel})` : ""}`,
    cells: plans.map((p) => {
      const f = feeOf(p, g);
      return f ? `${formatRate(f)} per hour` : "—";
    }),
  }));
  const base = plans[0];
  const monthlyRows = groups
    .map((g) => ({ g, f: feeOf(base, g) }))
    .filter((x): x is { g: PlanFee; f: PlanFee } => Boolean(x.f))
    .map(({ g, f }) => ({ label: classGroupLabel(g), cells: MONTHLY_HOURS.map((h) => monthly(f, h)) }));
  const notes = [...new Set(groups.map((g) => g.note).filter(Boolean))] as string[];
  const asOf = new Date(`${pricing.asOf}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const demo = pricing.demo?.active ? pricing.demo : null;

  return (
    <Section tone={tone} id="fees" className="scroll-mt-24">
      <JsonLd data={offerCatalog(plans, from, to, path)} />
      <SectionHeading eyebrow={eyebrow} title={heading} description={intro} />

      <div className="mt-8 grid gap-6">
        <ComparisonTable
          title="Hourly fee for one-to-one online tuition"
          columns={plans.map((p) => `${p.name} (${p.tagline})`)}
          rows={rateRows}
          caption={`Fees as published by Remedial One, last updated ${asOf}. One session = one student with one mentor.${notes.length ? ` ${notes.join(" ")}` : ""}`}
        />
        <ComparisonTable
          title={`What a month costs on ${base.name}`}
          columns={MONTHLY_HOURS.map((h) => `${h} hrs/month (${h / 4} a week)`)}
          rows={monthlyRows}
          caption={`Worked out as the hourly fee × hours booked. You choose how many hours to book; these are two common schedules, not fixed packages.`}
        />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <div key={p.code} className="rounded-2xl border border-border bg-white p-5">
            <h3 className="text-base font-semibold text-ink">
              What {p.name} includes {p.isFeatured ? <span className="ml-1 text-xs font-medium text-lime-deep">Recommended</span> : null}
            </h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-ink/80">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-white p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink">Free assessment, free counselling, low-cost demo class</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink/80">
          The learning-gap assessment and the parent counselling call cost nothing.
          {demo
            ? demo.firstFeeMinor > 0
              ? ` A demo class with a matched mentor costs ${formatMinorAmount(demo.firstFeeMinor, demo.currency)}${demo.includedDemos > 1 ? `, and that one fee covers ${demo.includedDemos} demo classes` : ""}, so you can see how the mentor teaches before choosing a plan.`
              : ` The first demo class is free${demo.includedDemos > 1 ? ` and covers ${demo.includedDemos} demo classes` : ""}, so you can see how the mentor teaches before choosing a plan.`
            : " A demo class can be arranged after counselling."}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button href="/enroll" variant="primary-black" size="md">
            Book a demo class
          </Button>
          <Button href="/book-counselling" variant="secondary-outline" size="md">
            Free parent counselling call
          </Button>
        </div>
      </div>
    </Section>
  );
}
