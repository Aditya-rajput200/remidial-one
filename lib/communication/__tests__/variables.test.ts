import { describe, expect, it } from "vitest";
import {
  extractVariables,
  hasUnresolvedTokens,
  incompatibleVariables,
  renderVariables,
  unknownVariables,
} from "@/lib/communication/variables";
import { renderEmail, renderedHasTokens, sanitizeEmailHtml } from "@/lib/communication/emailLayout";

describe("variable resolution", () => {
  it("substitutes known values", () => {
    const r = renderVariables("Hi {{lead_name}}, your demo is on {{ demo_date }}.", { lead_name: "Priya", demo_date: "12 Dec" });
    expect(r.text).toBe("Hi Priya, your demo is on 12 Dec.");
    expect(r.missing).toEqual([]);
  });

  it("uses the fallback only when the value is empty", () => {
    expect(renderVariables("Hi {{lead_name|there}}", { lead_name: "" }).text).toBe("Hi there");
    expect(renderVariables("Hi {{lead_name|there}}", { lead_name: "  " }).text).toBe("Hi there");
    expect(renderVariables("Hi {{lead_name|there}}", { lead_name: "Asha" }).text).toBe("Hi Asha");
  });

  it("reports missing values and leaves the token (never silently blank)", () => {
    const r = renderVariables("Fee: {{fee_amount}}", { fee_amount: null });
    expect(r.missing).toEqual(["fee_amount"]);
    expect(hasUnresolvedTokens(r.text)).toBe(true);
  });

  it("escapes contact data in HTML mode", () => {
    const r = renderVariables("<p>{{lead_name}}</p>", { lead_name: '<img src=x onerror="x">' }, { html: true });
    expect(r.text).toBe("<p>&lt;img src=x onerror=&quot;x&quot;&gt;</p>");
  });

  it("extracts variables, tracking fallbacks per use", () => {
    const uses = extractVariables("{{a_b|x}} {{a_b}} {{c}}", "{{c|y}}");
    expect(uses).toEqual([
      { name: "a_b", hasFallback: false },
      { name: "c", hasFallback: false },
    ]);
  });

  it("flags unknown variables and ones the audience can't resolve", () => {
    expect(unknownVariables("{{lead_name}} {{favourite_colour}}")).toEqual(["favourite_colour"]);
    expect(incompatibleVariables("LEADS", "Hi {{teacher_name}} {{lead_name}} {{company_name}}")).toEqual(["teacher_name"]);
    // A fallback makes it safe.
    expect(incompatibleVariables("LEADS", "Hi {{teacher_name|there}}")).toEqual([]);
    expect(incompatibleVariables("ONBOARDED_TEACHERS", "{{teacher_id}} {{onboarding_status}}")).toEqual([]);
  });
});

describe("email rendering", () => {
  const content = {
    subject: "Welcome {{lead_name}}",
    previewText: "From {{company_name}}",
    header: "Hello {{lead_name}}",
    bodyHtml: "<p>Your class: {{class_name}}</p><script>alert(1)</script>",
    footer: "Questions? {{support_email}}",
    ctaLabel: "Book a demo",
    ctaUrl: "https://example.com/demo",
  };

  it("renders a complete, personalised document without scripts", () => {
    const r = renderEmail(content, { lead_name: "Priya", class_name: "Class 8", company_name: "Remedial One", support_email: "help@x.com" }, { companyName: "Remedial One" });
    expect(r.missing).toEqual([]);
    expect(r.subject).toBe("Welcome Priya");
    expect(r.html).toContain("Class 8");
    expect(r.html).toContain("https://example.com/demo");
    expect(r.html).not.toContain("<script");
    expect(renderedHasTokens(r)).toBe(false);
  });

  it("returns missing variables so the caller refuses to send", () => {
    const r = renderEmail(content, { lead_name: "Priya", company_name: "R1", support_email: "a@b.co" }, { companyName: "R1" });
    expect(r.missing).toEqual(["class_name"]);
    expect(renderedHasTokens(r)).toBe(true);
  });

  it("drops a javascript: CTA", () => {
    const r = renderEmail({ ...content, ctaUrl: "javascript:alert(1)" }, { lead_name: "a", class_name: "b", company_name: "c", support_email: "d@e.fg" }, { companyName: "c" });
    expect(r.html).not.toContain("javascript:");
    expect(r.html).not.toContain("Book a demo");
  });

  it("sanitises event handlers and dangerous URLs", () => {
    const out = sanitizeEmailHtml('<p onclick="x()">a</p><a href="javascript:evil()">b</a><iframe src="x"></iframe><img src="data:text/html,x">');
    expect(out).not.toMatch(/onclick|javascript:|iframe|data:text/);
    expect(out).toContain("<p>a</p>");
  });
});
