import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db/prisma";
import { getDemoPricing } from "@/lib/enrollment/settings";
import { describePricing, formatMinorAmount } from "@/lib/demo-bookings/pricing";
import { planFeeSelect } from "@/lib/plans/plans";
import { formatRate, type PlanFee } from "@/lib/plans/shared";

// Public, read-only view of the fee data admins manage at /admin/plans and
// the demo pricing at Admin → Settings. Marketing pages render it live (ISR),
// so a price change in the admin reaches the public pages within the page's
// revalidate window — nothing is copied into source.

export type PublicPlan = {
  code: string;
  name: string;
  tagline: string;
  features: string[];
  isFeatured: boolean;
  fees: PlanFee[];
};

export type PublicDemoPricing = {
  active: boolean;
  currency: string;
  firstFeeMinor: number;
  includedDemos: number;
  summary: string;
};

export type PublicPricing = {
  plans: PublicPlan[];
  demo: PublicDemoPricing | null;
  /** ISO date (YYYY-MM-DD) of the most recent plan edit. */
  asOf: string;
};

/**
 * Fills the price placeholders used in lib/content/depth/commercial.ts:
 * `{fee:N}` → "₹800 per hour on Plan A, ₹960 per hour on Plan A+" for Class N,
 * `{demo}` → a sentence with the current demo price. Without pricing data the
 * placeholders become neutral wording, so text never shows a stale figure.
 */
export function fillPricing(text: string, pricing: PublicPricing | null): string {
  return text
    .replace(/\{fee:(\d+)\}/g, (_m, n: string) => {
      const classN = Number(n);
      const parts = (pricing?.plans ?? [])
        .map((p) => {
          const f = p.fees.find((x) => x.gradeFrom <= classN && classN <= x.gradeTo);
          return f ? `${formatRate(f)} per hour on ${p.name}` : null;
        })
        .filter(Boolean);
      return parts.length ? parts.join(", or ") : "shown in the fee table on this page";
    })
    .replace(/\{demo\}/g, () => {
      const d = pricing?.demo;
      if (!d || !d.active) return "A demo class with a matched mentor can be arranged after the free counselling call.";
      const covers = d.includedDemos > 1 ? ` and covers ${d.includedDemos} demo classes` : "";
      return d.firstFeeMinor > 0
        ? `A demo class with a matched mentor costs ${formatMinorAmount(d.firstFeeMinor, d.currency)}${covers}.`
        : `The first demo class with a matched mentor is free${covers}.`;
    });
}

export function fillFaqs<T extends { question: string; answer: string }>(faqs: T[], pricing: PublicPricing | null): T[] {
  return faqs.map((f) => ({ ...f, question: fillPricing(f.question, pricing), answer: fillPricing(f.answer, pricing) }));
}

/** Active plans + demo pricing, or null if the database can't be read (the section then hides). */
export const getPublicPricing = cache(async (): Promise<PublicPricing | null> => {
  try {
    const [plans, demo] = await Promise.all([
      prisma.learningPlan.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          code: true,
          name: true,
          tagline: true,
          features: true,
          isFeatured: true,
          updatedAt: true,
          fees: { select: planFeeSelect, orderBy: { gradeFrom: "asc" } },
        },
      }),
      getDemoPricing().catch(() => null),
    ]);
    if (plans.length === 0) return null;
    const latest = plans.reduce((d, p) => (p.updatedAt > d ? p.updatedAt : d), plans[0].updatedAt);
    const c = demo?.config;
    return {
      plans: plans.map((p) => ({ code: p.code, name: p.name, tagline: p.tagline, features: p.features, isFeatured: p.isFeatured, fees: p.fees })),
      demo: c
        ? {
            active: c.active,
            currency: c.currency,
            firstFeeMinor: c.initialFeeMinor,
            includedDemos: c.includedDemos,
            summary: describePricing(c),
          }
        : null,
      asOf: latest.toISOString().slice(0, 10),
    };
  } catch (err) {
    console.error("[publicPricing] could not load plans", err);
    return null;
  }
});
