import { describe, expect, it } from "vitest";
import { ctrCopy, ctrPaths, fillCtr } from "@/lib/seo/ctr";
import { cityPages } from "@/lib/content/cities";
import type { PublicPricing } from "@/lib/plans/publicPricing";

// A four-digit fee is the longest a real price fill gets ("from ₹1,200/hr").
const pricing = {
  plans: [{ fees: [{ gradeFrom: 3, gradeTo: 12, rateMinor: 120000, currency: "INR" }] }],
  demo: null,
  asOf: "2026-12-08",
} as unknown as PublicPricing;

const rows = [
  ...ctrPaths().map((p) => ({ path: p, ...ctrCopy(p)! })),
  ...cityPages.map((c) => ({ path: `/online-tuition/${c.slug}`, title: c.title, description: c.metaDescription })),
];

describe("CTR copy", () => {
  it.each(rows)("$path fits the SERP (title ≤ 60, description ≤ 160)", ({ title, description }) => {
    for (const p of [pricing, null]) {
      expect(fillCtr(title, p, { titleCase: true }).length).toBeLessThanOrEqual(60);
      expect(fillCtr(description, p).length).toBeLessThanOrEqual(160);
    }
  });

  it("never promises a free demo and leaves no placeholder", () => {
    for (const r of rows) {
      const text = fillCtr(`${r.title} ${r.description}`, null);
      expect(text.toLowerCase()).not.toContain("free demo");
      expect(text).not.toMatch(/\{price/);
    }
  });

  it("titles are unique", () => {
    const titles = rows.map((r) => fillCtr(r.title, pricing, { titleCase: true }));
    expect(new Set(titles).size).toBe(titles.length);
  });
});
