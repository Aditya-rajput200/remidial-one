import { describe, expect, it } from "vitest";
import { deriveSource } from "@/lib/analytics/attribution";
import { buildWhatsappMessage } from "@/lib/leads/whatsapp";
import { toCrmAttribution } from "@/lib/leads/attribution";
import { inlineLeadSchema, counsellingRequestSchema } from "@/lib/validation/leads";

describe("deriveSource", () => {
  it("prefers UTM params", () => {
    expect(deriveSource({ utmSource: "newsletter", utmMedium: "email", referrerHost: "www.google.com" })).toBe("newsletter / email");
  });
  it("classifies search engines, AI assistants, referrals and direct", () => {
    expect(deriveSource({ referrerHost: "www.google.co.in" })).toBe("google / organic");
    expect(deriveSource({ referrerHost: "www.bing.com" })).toBe("bing / organic");
    expect(deriveSource({ referrerHost: "chatgpt.com" })).toBe("chatgpt / ai-referral");
    expect(deriveSource({ referrerHost: "www.perplexity.ai" })).toBe("perplexity / ai-referral");
    expect(deriveSource({ referrerHost: "parentsforum.in" })).toBe("parentsforum.in / referral");
    expect(deriveSource({})).toBe("(direct) / (none)");
  });
  it("treats own-site referrers as direct", () => {
    expect(deriveSource({ referrerHost: "www.remedial-one.in", ownHost: "www.remedial-one.in" })).toBe("(direct) / (none)");
  });
});

describe("buildWhatsappMessage", () => {
  it("includes class, subject, board, need and page", () => {
    expect(
      buildWhatsappMessage({ classLevel: "10", subject: "Maths", board: "CBSE", need: "board exam revision", pagePath: "/online-tuition/class-10" }),
    ).toBe(
      "Hi Remedial One! I'm looking for board exam revision for CBSE Class 10 Maths. Could you explain how the free learning-gap assessment works and suggest the next step? I found you while browsing /online-tuition/class-10.",
    );
  });
  it("degrades gracefully with no context", () => {
    expect(buildWhatsappMessage({})).toBe(
      "Hi Remedial One! I'm looking for one-to-one tuition. Could you explain how the free learning-gap assessment works and suggest the next step?",
    );
  });
});

describe("inlineLeadSchema", () => {
  const valid = { studentName: "Asha", whatsapp: "98765 43210", classLevel: "9", subject: "Maths" };
  it("normalises WhatsApp numbers", () => {
    expect(inlineLeadSchema.parse(valid).whatsapp).toBe("9876543210");
    expect(inlineLeadSchema.parse({ ...valid, whatsapp: "+91 (98765) 43210" }).whatsapp).toBe("+919876543210");
  });
  it("rejects short numbers", () => {
    expect(inlineLeadSchema.safeParse({ ...valid, whatsapp: "12345" }).success).toBe(false);
  });
  it("never fails a lead because of malformed attribution", () => {
    const r = inlineLeadSchema.safeParse({ ...valid, attribution: "garbage" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.attribution).toBeUndefined();
  });
  it("truncates oversized attribution fields instead of rejecting", () => {
    const r = inlineLeadSchema.parse({ ...valid, attribution: { utmSource: "x".repeat(500), conversionPage: "/remedial-classes" } });
    expect(r.attribution?.utmSource).toHaveLength(100);
    expect(r.attribution?.conversionPage).toBe("/remedial-classes");
  });
});

describe("counsellingRequestSchema", () => {
  it("still accepts submissions without attribution (old clients)", () => {
    const r = counsellingRequestSchema.safeParse({ parentName: "P", studentName: "S", email: "p@example.com", phone: "9876543210" });
    expect(r.success).toBe(true);
  });
});

describe("toCrmAttribution", () => {
  it("keeps source low-cardinality and uses the conversion page as landingPage", () => {
    expect(
      toCrmAttribution({ firstSource: "google / organic", firstLandingPage: "/learn/maths/squares-1-to-30", conversionPage: "/online-tuition/maths" }, "website-inline"),
    ).toMatchObject({ source: "google / organic", landingPage: "/online-tuition/maths" });
    expect(toCrmAttribution(undefined, "website-inline").source).toBe("website-inline");
  });
});
