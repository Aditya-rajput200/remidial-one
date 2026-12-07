import { describe, expect, it } from "vitest";
import {
  automationIdempotencyKey,
  campaignIdempotencyKey,
  isValidEmail,
  screenRecipients,
  summarizeScreening,
  type ScreenableContact,
  type ScreenOptions,
} from "@/lib/communication/recipients";

const c = (id: string, email: string | null, vars: Record<string, string | null> = { lead_name: "X" }): ScreenableContact => ({
  contactType: "LEAD",
  contactId: id,
  email,
  name: id,
  vars,
});

const base: ScreenOptions = {
  purpose: "MARKETING",
  suppressions: new Map(),
  consent: new Map(),
  consentMode: "SOFT_OPT_IN",
  templateTexts: ["Hi {{lead_name}}"],
};

describe("duplicate prevention & exclusions", () => {
  it("sends one email per address even when contacts share it (case-insensitive)", () => {
    const rows = screenRecipients([c("1", "Parent@Example.com"), c("2", "parent@example.com "), c("3", "other@example.com")], base);
    expect(rows.map((r) => [r.contact.contactId, r.reason])).toEqual([
      ["1", null],
      ["2", "DUPLICATE"],
      ["3", null],
    ]);
  });

  it("a suppressed first copy doesn't make the second copy a 'duplicate'", () => {
    const suppressions = new Map([["a@x.com", { scope: "ALL" as const }]]);
    const rows = screenRecipients([c("1", "a@x.com"), c("2", "a@x.com")], { ...base, suppressions });
    expect(rows.map((r) => r.reason)).toEqual(["SUPPRESSED", "SUPPRESSED"]);
  });

  it("excludes missing / invalid addresses", () => {
    const rows = screenRecipients([c("1", null), c("2", "not-an-email"), c("3", "a@b")], base);
    expect(rows.map((r) => r.reason)).toEqual(["NO_EMAIL", "INVALID_EMAIL", "INVALID_EMAIL"]);
  });

  it("marketing unsubscribe blocks marketing but not service mail; ALL blocks both", () => {
    const suppressions = new Map([
      ["m@x.com", { scope: "MARKETING" as const }],
      ["a@x.com", { scope: "ALL" as const }],
    ]);
    const contacts = [c("1", "m@x.com"), c("2", "a@x.com")];
    expect(screenRecipients(contacts, { ...base, suppressions }).map((r) => r.reason)).toEqual(["UNSUBSCRIBED", "SUPPRESSED"]);
    expect(screenRecipients(contacts, { ...base, suppressions, purpose: "SERVICE" }).map((r) => r.reason)).toEqual([null, "SUPPRESSED"]);
  });

  it("consent: soft opt-in allows unknown, explicit requires a yes; a recorded no always blocks marketing", () => {
    const consent = new Map<string, boolean | null>([
      ["yes@x.com", true],
      ["no@x.com", false],
    ]);
    const contacts = [c("1", "yes@x.com"), c("2", "no@x.com"), c("3", "unknown@x.com")];
    expect(screenRecipients(contacts, { ...base, consent }).map((r) => r.reason)).toEqual([null, "NO_CONSENT", null]);
    expect(screenRecipients(contacts, { ...base, consent, consentMode: "EXPLICIT" }).map((r) => r.reason)).toEqual([null, "NO_CONSENT", "NO_CONSENT"]);
    expect(screenRecipients(contacts, { ...base, consent, consentMode: "EXPLICIT", purpose: "SERVICE" }).map((r) => r.reason)).toEqual([null, null, null]);
  });

  it("excludes contacts missing a variable without fallback, and lists which", () => {
    const rows = screenRecipients(
      [c("1", "a@x.com", { lead_name: "A", demo_date: "1 Jan" }), c("2", "b@x.com", { lead_name: "B", demo_date: "" })],
      { ...base, templateTexts: ["Hi {{lead_name}}", "Demo on {{demo_date}} {{class_name|soon}}"] },
    );
    expect(rows[0].included).toBe(true);
    expect(rows[1]).toMatchObject({ included: false, reason: "MISSING_VARIABLES", missingVariables: ["demo_date"] });
    expect(summarizeScreening(rows)).toEqual({ total: 2, included: 1, excludedCount: 1, excluded: { MISSING_VARIABLES: 1 } });
  });

  it("idempotency keys are stable per campaign+address and per execution+step", () => {
    expect(campaignIdempotencyKey("cmp1", " A@X.com ")).toBe(campaignIdempotencyKey("cmp1", "a@x.com"));
    expect(campaignIdempotencyKey("cmp1", "a@x.com")).not.toBe(campaignIdempotencyKey("cmp2", "a@x.com"));
    expect(automationIdempotencyKey("ex1", "s1")).toBe("automation:ex1:s1");
  });

  it("email validation", () => {
    expect(isValidEmail("parent.name+tag@school.co.in")).toBe(true);
    expect(isValidEmail("a..b@x.com")).toBe(false);
    expect(isValidEmail("a b@x.com")).toBe(false);
  });
});
