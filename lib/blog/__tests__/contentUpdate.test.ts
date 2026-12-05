import { describe, expect, it } from "vitest";
import { contentUpdatedPatch, isMaterialChange, textChangeRatio } from "@/lib/blog/contentUpdate";

const para = (n: number, word = "study") => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ");
const base = { title: "Class 10 Pre-Board Plan", excerpt: "A three week plan.", content: `<p>${para(400)}</p>` };
const now = new Date("2026-12-05T10:00:00Z");

describe("textChangeRatio", () => {
  it("is 0 for identical text and ignores markup and case", () => {
    expect(textChangeRatio("<p>Hello World</p>", "hello <b>world</b>")).toBe(0);
  });
  it("is 0 when paragraphs are only reordered", () => {
    expect(textChangeRatio("<p>a b</p><p>c d</p>", "<p>c d</p><p>a b</p>")).toBe(0);
  });
  it("is about the share of words rewritten", () => {
    const after = `<p>${para(300)} ${para(100, "exam")}</p>`;
    expect(textChangeRatio(base.content, after)).toBeCloseTo(0.25, 2);
  });
});

describe("isMaterialChange", () => {
  it("treats a typo fix as not material", () => {
    const after = { ...base, content: base.content.replace("study5", "studyfive") };
    expect(isMaterialChange(base, after)).toBe(false);
  });
  it("treats a new section as material", () => {
    const after = { ...base, content: `${base.content}<h2>New</h2><p>${para(40, "revise")}</p>` };
    expect(isMaterialChange(base, after)).toBe(true);
  });
  it("treats a real title change as material, punctuation/case alone as not", () => {
    expect(isMaterialChange(base, { ...base, title: "Class 10 Board Exam Plan" })).toBe(true);
    expect(isMaterialChange(base, { ...base, title: "class 10 pre-board plan!" })).toBe(false);
  });
});

describe("contentUpdatedPatch", () => {
  it("stamps the first publish", () => {
    expect(contentUpdatedPatch({ ...base, status: "IN_REVIEW" }, { status: "PUBLISHED" }, now)).toEqual({ contentUpdatedAt: now });
    expect(contentUpdatedPatch(null, { status: "PUBLISHED", ...base }, now)).toEqual({ contentUpdatedAt: now });
  });
  it("leaves drafts alone", () => {
    expect(contentUpdatedPatch({ ...base, status: "DRAFT" }, { status: "DRAFT", title: "New" }, now)).toEqual({});
  });
  it("ignores small or non-text edits to a live post", () => {
    const live = { ...base, status: "PUBLISHED" };
    expect(contentUpdatedPatch(live, { status: "PUBLISHED" }, now)).toEqual({});
    expect(contentUpdatedPatch(live, { status: "PUBLISHED", content: base.content.replace("study1 ", "") }, now)).toEqual({});
  });
  it("stamps a material edit to a live post", () => {
    const live = { ...base, status: "PUBLISHED" };
    const content = `${base.content}<p>${para(60, "mock")}</p>`;
    expect(contentUpdatedPatch(live, { status: "PUBLISHED", content }, now)).toEqual({ contentUpdatedAt: now });
  });
});
