import { describe, expect, it } from "vitest";
import { signSvix, verifySvixSignature } from "@/lib/communication/webhookSignature";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "@/lib/communication/unsubscribeToken";
import { followingKey, validateFlow, type StepInput } from "@/lib/communication/automationGraph";
import { buildMetaTemplatePayload, buildTemplateMessage, normalizeWhatsAppNumber, whatsappProblems } from "@/lib/communication/whatsappPayload";

describe("webhook signatures", () => {
  const secret = "whsec_" + Buffer.from("super-secret-key-material").toString("base64");
  const payload = JSON.stringify({ type: "email.delivered" });
  const ts = String(Math.floor(Date.now() / 1000));

  it("accepts a valid signature and rejects tampering / replay", () => {
    const sig = signSvix(payload, "msg_1", ts, secret);
    expect(verifySvixSignature({ payload, id: "msg_1", timestamp: ts, signatureHeader: `v1,bogus ${sig}`, secret })).toBe(true);
    expect(verifySvixSignature({ payload: payload + " ", id: "msg_1", timestamp: ts, signatureHeader: sig, secret })).toBe(false);
    expect(verifySvixSignature({ payload, id: "msg_2", timestamp: ts, signatureHeader: sig, secret })).toBe(false);
    const old = String(Number(ts) - 3600);
    expect(verifySvixSignature({ payload, id: "msg_1", timestamp: old, signatureHeader: signSvix(payload, "msg_1", old, secret), secret })).toBe(false);
  });
});

describe("unsubscribe tokens", () => {
  it("round-trips and rejects forgeries", () => {
    const t = createUnsubscribeToken("Parent@X.com", "m1", "k");
    expect(verifyUnsubscribeToken(t, "k")).toEqual({ email: "parent@x.com", messageId: "m1" });
    expect(verifyUnsubscribeToken(t, "other-key")).toBeNull();
    const [payload] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ e: "victim@x.com" })).toString("base64url");
    expect(verifyUnsubscribeToken(`${forged}.${t.split(".")[1]}`, "k")).toBeNull();
    expect(verifyUnsubscribeToken(payload, "k")).toBeNull();
  });
});

describe("automation flow", () => {
  const steps: StepInput[] = [
    { key: "s1", type: "SEND_EMAIL", templateId: "t1", nextKey: "w1" },
    { key: "w1", type: "WAIT", waitMinutes: 1440, nextKey: "c1" },
    { key: "c1", type: "CONDITION", condition: { combinator: "AND", rules: [{ field: "stage", op: "in", value: ["CONTACTED"] }] }, trueKey: "s2", falseKey: "s3" },
    { key: "s2", type: "SEND_EMAIL", templateId: "t2" },
    { key: "s3", type: "SEND_EMAIL", templateId: "t3" },
  ];

  it("accepts the example welcome → wait → branch flow", () => {
    expect(validateFlow("LEADS", "s1", steps)).toEqual([]);
    expect(followingKey(steps[2], true)).toBe("s2");
    expect(followingKey(steps[2], false)).toBe("s3");
  });

  it("rejects cycles, dangling links, empty templates and bad waits", () => {
    const loop = steps.map((s) => (s.key === "s2" ? { ...s, nextKey: "s1" } : s));
    expect(validateFlow("LEADS", "s1", loop).join(" ")).toMatch(/loops back/);
    expect(validateFlow("LEADS", "s1", [{ key: "s1", type: "SEND_EMAIL", templateId: "t", nextKey: "nope" }]).join(" ")).toMatch(/doesn't exist/);
    expect(validateFlow("LEADS", "s1", [{ key: "s1", type: "SEND_EMAIL" }]).join(" ")).toMatch(/template/);
    expect(validateFlow("LEADS", "s1", [{ key: "s1", type: "WAIT", waitMinutes: 0 }]).join(" ")).toMatch(/wait/);
    expect(validateFlow("LEADS", null, steps).join(" ")).toMatch(/first step/);
  });
});

describe("WhatsApp payloads", () => {
  const t = {
    name: "demo_reminder",
    category: "UTILITY" as const,
    language: "en",
    headerType: "TEXT",
    headerText: "Hi {{lead_name}}",
    body: "Your demo is on {{demo_date}} at {{demo_time}}. Reply to confirm.",
    footer: "Remedial One",
    buttons: [{ type: "QUICK_REPLY" as const, text: "Confirm" }],
    variableExamples: { lead_name: "Priya", demo_date: "12 Dec", demo_time: "5 pm" },
  };

  it("builds a NAMED-parameter template with examples", () => {
    const p = buildMetaTemplatePayload(t);
    expect(p.parameter_format).toBe("NAMED");
    expect(p.components[0]).toMatchObject({ type: "HEADER", example: { header_text_named_params: [{ param_name: "lead_name", example: "Priya" }] } });
    expect(p.components[1]).toMatchObject({ type: "BODY" });
    expect(whatsappProblems(t)).toEqual([]);
  });

  it("flags missing examples, fallbacks and bad bodies", () => {
    expect(whatsappProblems({ ...t, variableExamples: {} }).join(" ")).toMatch(/example value/);
    expect(whatsappProblems({ ...t, body: "{{lead_name}} hello" }).join(" ")).toMatch(/starts or ends/);
    expect(whatsappProblems({ ...t, body: "Hi {{lead_name|there}} ok" }).join(" ")).toMatch(/fallbacks/);
  });

  it("builds a send payload and reports missing values", () => {
    const ok = buildTemplateMessage(t, "919876543210", { lead_name: "Priya", demo_date: "12 Dec", demo_time: "5 pm" });
    expect(ok.missing).toEqual([]);
    expect(ok.payload).toMatchObject({ messaging_product: "whatsapp", to: "919876543210", type: "template" });
    expect(buildTemplateMessage(t, "91", { lead_name: "P" }).missing).toEqual(["demo_date", "demo_time"]);
  });

  it("normalises Indian numbers", () => {
    expect(normalizeWhatsAppNumber("098765 43210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("+1 (415) 555-0100")).toBe("14155550100");
    expect(normalizeWhatsAppNumber("123")).toBeNull();
  });
});
