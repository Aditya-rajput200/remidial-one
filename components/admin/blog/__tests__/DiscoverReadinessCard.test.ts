import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DiscoverReadiness } from "@/lib/blog/discoverReadiness";

const data: DiscoverReadiness = {
  totals: { published: 33, coverOk: 31, coverNeedsWork: 2, headlineFails: 1, headlineWarns: 0, freshPosts: 1 },
  needsWork: [
    {
      id: "p1",
      slug: "no-cover-post",
      title: "Best Online English Tuition for CBSE Students",
      publishedAt: "2026-12-01T00:00:00.000Z",
      updatedAt: null,
      cover: { status: "missing" },
      headline: { fails: 0, warns: 0, first: null },
    },
    {
      id: "p2",
      slug: "small-cover",
      title: "SHOCKING exam tips",
      publishedAt: "2026-12-02T00:00:00.000Z",
      updatedAt: null,
      cover: { status: "small", width: 800, height: 450 },
      headline: { fails: 2, warns: 1, first: "No ALL-CAPS words: Write SHOCKING in normal case." },
    },
  ],
  fresh: [
    {
      id: "p3",
      slug: "fresh",
      title: "Class 10 Pre-Board Exam Preparation",
      publishedAt: "2026-12-04T20:15:28.339Z",
      updatedAt: null,
      cover: { status: "ok", width: 1536, height: 1024 },
      headline: { fails: 0, warns: 0, first: null },
    },
  ],
  checkedAt: "2026-12-05T00:00:00.000Z",
};

vi.mock("@/lib/client/apiCache", () => ({
  useApi: () => ({ data, error: undefined, isLoading: false, isValidating: false, mutate: () => {} }),
}));

const { DiscoverReadinessCard } = await import("@/components/admin/blog/DiscoverReadinessCard");

describe("DiscoverReadinessCard", () => {
  const html = renderToStaticMarkup(createElement(DiscoverReadinessCard));

  it("summarises the totals in the collapsed header", () => {
    expect(html).toContain("31/33 covers ready · 1 headline problems · 1 in the 72-hour window");
  });
  it("lists posts that need work with the reason and an edit link", () => {
    expect(html).toContain('href="/admin/blog/p1/edit"');
    expect(html).toContain("No cover (branded card used)");
    expect(html).toContain("Cover under 1200px (800×450)");
    expect(html).toContain("No ALL-CAPS words: Write SHOCKING in normal case.");
  });
  it("lists the fresh posts", () => {
    expect(html).toContain("Class 10 Pre-Board Exam Preparation");
  });
});
