import { describe, expect, it } from "vitest";
import { keywordsFor, keywordHref, landingPagePaths, MIN_KEYWORDS } from "@/lib/seo/keywords";
import { isRedirectedPath } from "@/lib/seo/redirects";

describe("landing-page keyword clusters", () => {
  const paths = landingPagePaths();

  it("covers every landing page", () => {
    expect(paths.length).toBeGreaterThan(40);
  });

  it.each(paths)("%s has at least MIN_KEYWORDS unique terms", (path) => {
    const kws = keywordsFor(path);
    expect(new Set(kws).size).toBe(kws.length);
    expect(kws.length).toBeGreaterThanOrEqual(MIN_KEYWORDS);
  });

  it("never links a term to a redirected URL", () => {
    for (const path of paths) {
      for (const k of keywordsFor(path)) {
        const href = keywordHref(k);
        if (href) expect(isRedirectedPath(href)).toBe(false);
      }
    }
  });

  it("routes terms to the most specific page", () => {
    expect(keywordHref("home tuition in bangalore")).toBe("/online-tuition/bengaluru");
    expect(keywordHref("cbse class 10 tuition")).toBe("/online-tuition/class-10");
    expect(keywordHref("online tuition for class 5 to 12")).toBe("/online-tuition");
    expect(keywordHref("isc tuition online")).toBe("/online-tuition/icse");
    expect(keywordHref("igcse maths tuition")).toBe("/online-tuition/igcse");
    expect(keywordHref("online maths tuition")).toBe("/online-tuition/maths");
    expect(keywordHref("social science tuition")).toBe("/online-tuition/social-science");
    expect(keywordHref("remedial classes online")).toBe("/remedial-classes");
    expect(keywordHref("remedial one")).toBe("/");
    expect(keywordHref("public speaking classes for kids")).toBe("/skills/public-speaking");
  });
});
