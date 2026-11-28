import { describe, expect, it } from "vitest";
import { inventory, gatedInventory, sitemapEntries, robotsFor, type SitemapGroup } from "@/lib/seo/inventory";
import { seoRedirects, isRedirectedPath } from "@/lib/seo/redirects";

const groups: SitemapGroup[] = ["pages", "tuition", "learn", "skills", "mentors", "jobs"];

describe("SEO inventory integrity", () => {
  it("has no duplicate URLs", () => {
    const paths = inventory.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("never lists a redirected URL as indexable or in a sitemap", () => {
    for (const p of gatedInventory()) {
      if (isRedirectedPath(p.path)) expect(p.verdict.indexable).toBe(false);
    }
    for (const g of groups) {
      for (const p of sitemapEntries(g)) expect(isRedirectedPath(p.path)).toBe(false);
    }
  });

  it("sitemaps contain only gate-passing pages with a real YYYY-MM-DD lastmod", () => {
    for (const g of groups) {
      for (const p of sitemapEntries(g)) {
        expect(p.verdict.indexable).toBe(true);
        expect(p.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("has no two indexable pages competing for the same primary keyword", () => {
    const seen = new Map<string, string>();
    for (const p of gatedInventory()) {
      if (!p.verdict.indexable || !p.primaryKeyword) continue;
      const key = p.primaryKeyword.toLowerCase();
      expect(seen.get(key), `"${key}" targeted by ${seen.get(key)} and ${p.path}`).toBeUndefined();
      seen.set(key, p.path);
    }
  });

  it("has no duplicate titles among indexable pages", () => {
    const seen = new Map<string, string>();
    for (const p of gatedInventory()) {
      if (!p.verdict.indexable) continue;
      const key = p.title.toLowerCase();
      expect(seen.get(key), `title "${p.title}" on ${seen.get(key)} and ${p.path}`).toBeUndefined();
      seen.set(key, p.path);
    }
  });

  it("redirects never chain and never point at another redirected URL", () => {
    for (const r of seoRedirects) {
      const dest = r.destination.split("#")[0];
      expect(isRedirectedPath(dest), `${r.source} → ${r.destination} chains`).toBe(false);
    }
  });

  it("non-blog redirect destinations are real inventory pages", () => {
    const paths = new Set(inventory.map((p) => p.path));
    for (const r of seoRedirects) {
      const dest = r.destination.split("#")[0];
      if (dest.startsWith("/blog/")) continue;
      expect(paths.has(dest), `${r.source} → ${dest} is not in the inventory`).toBe(true);
    }
  });

  it("robotsFor defaults unknown pages to indexable and redirected ones to noindex", () => {
    expect(robotsFor("/some-hand-written-page").index).toBe(true);
    expect(robotsFor("/subjects/physics").index).toBe(false);
  });
});
