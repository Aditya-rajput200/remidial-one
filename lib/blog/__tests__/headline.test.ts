import { describe, expect, it } from "vitest";
import { checkHeadline, headlineChecklist } from "@/lib/blog/headline";

const fails = (t: string) => checkHeadline(t).filter((i) => i.level === "fail").map((i) => i.check);
const warns = (t: string) => checkHeadline(t).filter((i) => i.level === "warn").map((i) => i.check);

describe("checkHeadline", () => {
  it("passes clear, factual titles, including exam acronyms", () => {
    expect(checkHeadline("Class 10 Pre-Board Exam Preparation: A 3-Week Plan That Works")).toEqual([]);
    expect(checkHeadline("CBSE vs ICSE: Which Board Suits Your Child in Class 6?")).toEqual([]);
    expect(checkHeadline("Why Does My Child Study Hard but Still Get Low Marks? 7 Possible Reasons")).toEqual([]);
    expect(checkHeadline("NEET and JEE Prep in Class 11: How to Balance Boards and Entrance Exams")).toEqual([]);
  });

  it("fails ALL-CAPS words that aren't acronyms", () => {
    expect(fails("The BEST Way to Revise Maths Before Board Exams")).toEqual(["No ALL-CAPS words"]);
  });

  it("fails stacked punctuation, warns on a single exclamation", () => {
    expect(fails("Board Exams Are Next Month — Is Your Child Ready?!")).toContain("No stacked punctuation");
    expect(warns("Board Exams Are Next Month: Start Revising Today!")).toContain("Avoid exclamation marks");
  });

  it("fails click-bait and guarantees", () => {
    expect(fails("You Won't Believe How Fast This Student Improved in Maths")).toContain("No click-bait or over-promising");
    expect(fails("Shocking Reasons Your Child Is Failing Science Tests")).toContain("No click-bait or over-promising");
    expect(fails("Guaranteed 95% in Class 10 Boards With This Study Plan")).toContain("No click-bait or over-promising");
    expect(fails("One Simple Trick to Remember Every Chemistry Formula")).toContain("No click-bait or over-promising");
  });

  it("warns when the title withholds the point", () => {
    expect(warns("This One Habit Will Change How Your Child Studies Forever")).toContain("Say what the reader gets");
    expect(warns("Most Students Lose Marks in Geometry Proofs. Here's Why")).toContain("Say what the reader gets");
  });

  it("warns on very short or very long titles", () => {
    expect(warns("Study Tips")).toEqual(["Descriptive length"]);
    expect(warns("A".repeat(5) + " " + "word ".repeat(30))).toContain("Descriptive length");
  });
});

describe("headlineChecklist", () => {
  it("returns a single pass row for a clean title", () => {
    expect(headlineChecklist("Class 10 Pre-Board Exam Preparation: A 3-Week Plan")).toEqual([
      { check: "Headline (Google Discover)", status: "pass", detail: "Clear, factual, no click-bait." },
    ]);
  });
  it("returns one row per issue, prefixed for the QA panel", () => {
    const rows = headlineChecklist("SHOCKING Exam Results!!");
    expect(rows.every((r) => r.check.startsWith("Headline (Google Discover): "))).toBe(true);
    expect(rows.filter((r) => r.status === "fail").length).toBeGreaterThanOrEqual(3);
  });
});
