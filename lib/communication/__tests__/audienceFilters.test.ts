import { describe, expect, it } from "vitest";
import { matchesFilter, matchesRule, validateFilter, type ContactFields, type FilterGroup } from "@/lib/communication/filters";

const now = new Date("2026-12-06T12:00:00Z");

const leads: (ContactFields & { id: string })[] = [
  { id: "a", stage: "CONTACTED", source: "book-counselling", class: "Class 8", board: "CBSE", subjects: ["Maths", "Science"], registered_at: "2026-12-01T10:00:00Z", last_follow_up: "2026-12-05T10:00:00Z", has_demo: false },
  { id: "b", stage: "DEMO_BOOKED", source: "inline:class", class: "Class 10", board: "ICSE", subjects: ["Maths"], registered_at: "2026-11-01T10:00:00Z", last_follow_up: null, has_demo: true },
  { id: "c", stage: "LOST", source: null, class: "Class 8", board: "CBSE", subjects: [], registered_at: "2026-10-01T10:00:00Z", last_follow_up: "2026-10-02T10:00:00Z", has_demo: false },
];

const run = (group: FilterGroup) => leads.filter((l) => matchesFilter(l, group, now)).map((l) => l.id);

describe("audience filtering", () => {
  it("empty filter matches everyone", () => {
    expect(run({ combinator: "AND", rules: [] })).toEqual(["a", "b", "c"]);
  });

  it("enum in / not_in (case-insensitive)", () => {
    expect(run({ combinator: "AND", rules: [{ field: "stage", op: "in", value: ["contacted", "DEMO_BOOKED"] }] })).toEqual(["a", "b"]);
    expect(run({ combinator: "AND", rules: [{ field: "stage", op: "not_in", value: ["LOST"] }] })).toEqual(["a", "b"]);
  });

  it("AND requires every rule; OR any", () => {
    const rules = [
      { field: "board", op: "in" as const, value: ["CBSE"] },
      { field: "stage", op: "in" as const, value: ["DEMO_BOOKED"] },
    ];
    expect(run({ combinator: "AND", rules })).toEqual([]);
    expect(run({ combinator: "OR", rules })).toEqual(["a", "b", "c"]);
  });

  it("nested groups: CBSE AND (Contacted OR has demo)", () => {
    expect(
      run({
        combinator: "AND",
        rules: [{ field: "board", op: "in", value: ["CBSE"] }],
        groups: [
          {
            combinator: "OR",
            rules: [
              { field: "stage", op: "in", value: ["CONTACTED"] },
              { field: "has_demo", op: "is_true" },
            ],
          },
        ],
      }),
    ).toEqual(["a"]);
  });

  it("date rules: within last N days, more than N days ago, before/after, empty", () => {
    expect(run({ combinator: "AND", rules: [{ field: "registered_at", op: "within_last_days", value: 7 }] })).toEqual(["a"]);
    expect(run({ combinator: "AND", rules: [{ field: "registered_at", op: "more_than_days_ago", value: 30 }] })).toEqual(["b", "c"]);
    expect(run({ combinator: "AND", rules: [{ field: "registered_at", op: "after", value: "2026-11-01" }] })).toEqual(["a"]);
    expect(run({ combinator: "AND", rules: [{ field: "registered_at", op: "before", value: "2026-11-01" }] })).toEqual(["c"]);
    expect(run({ combinator: "AND", rules: [{ field: "last_follow_up", op: "is_empty" }] })).toEqual(["b"]);
  });

  it("multi-value rules", () => {
    expect(run({ combinator: "AND", rules: [{ field: "subjects", op: "has_any", value: ["science"] }] })).toEqual(["a"]);
    expect(run({ combinator: "AND", rules: [{ field: "subjects", op: "has_none", value: ["Maths"] }] })).toEqual(["c"]);
  });

  it("enum rule with no values matches nothing (never 'everyone' by accident)", () => {
    expect(matchesRule({ stage: "NEW" }, { field: "stage", op: "in", value: [] })).toBe(false);
  });

  it("number rules (assigned students)", () => {
    expect(matchesRule({ assigned_students: 3 }, { field: "assigned_students", op: "gt", value: 2 })).toBe(true);
    expect(matchesRule({ assigned_students: 0 }, { field: "assigned_students", op: "eq", value: 0 })).toBe(true);
  });

  it("validates filters against the audience's field catalog", () => {
    expect(validateFilter("LEADS", { combinator: "AND", rules: [{ field: "stage", op: "in", value: ["NEW_INQUIRY"] }] })).toEqual([]);
    expect(validateFilter("LEADS", { combinator: "AND", rules: [{ field: "teacher_rating", op: "in", value: ["x"] }] })[0]).toMatch(/isn't a filter/);
    expect(validateFilter("TEACHERS", { combinator: "AND", rules: [{ field: "status", op: "in", value: [] }] })[0]).toMatch(/needs a value/);
    expect(validateFilter("STUDENTS", { combinator: "AND", rules: [{ field: "class", op: "gt", value: 3 }] })[0]).toMatch(/can't use/);
  });
});
