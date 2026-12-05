import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeadlineHints } from "@/components/blog/HeadlineHints";

const render = (title: string) => renderToStaticMarkup(createElement(HeadlineHints, { title }));

describe("HeadlineHints", () => {
  it("stays quiet until there's a real title", () => {
    expect(render("Class")).toBe("");
  });
  it("confirms a clean headline", () => {
    expect(render("Class 10 Pre-Board Exam Preparation: A 3-Week Plan")).toContain("Discover-friendly");
  });
  it("lists fails in error colour and warnings in warning colour", () => {
    const html = render("SHOCKING Board Exam Tips!");
    expect(html).toContain("text-error");
    expect(html).toContain("No ALL-CAPS words");
    expect(render("Board Exams Next Month: Start Revising Today!")).toContain("text-warning");
  });
});
