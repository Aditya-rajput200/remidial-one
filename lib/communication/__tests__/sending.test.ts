import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-ins for the two tables sendOne touches.
const db = vi.hoisted(() => ({
  messages: new Map<string, Record<string, unknown>>(),
  suppressed: new Map<string, { scope: "MARKETING" | "ALL" }>(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    emailMessageLog: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => db.messages.get(where.id) ?? null),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = { ...db.messages.get(where.id), ...data };
        db.messages.set(where.id, row);
        return row;
      }),
    },
    emailUnsubscribe: {
      findUnique: vi.fn(async ({ where }: { where: { email: string } }) => db.suppressed.get(where.email) ?? null),
    },
  },
}));

import { sendOne } from "@/lib/communication/queue.server";
import { createResendProvider } from "@/lib/communication/provider/resend";
import type { EmailProvider, OutboundEmail } from "@/lib/communication/provider/types";
import { UNSUBSCRIBE_PLACEHOLDER } from "@/lib/communication/emailLayout";

function message(overrides: Record<string, unknown> = {}) {
  return {
    id: "m1",
    idempotencyKey: "campaign:c1:a@x.com",
    campaignId: "c1",
    automationId: null,
    purpose: "MARKETING",
    toEmail: "a@x.com",
    fromName: "Remedial One",
    fromEmail: "hello@remedialone.com",
    replyTo: null,
    subject: "Hello Priya",
    html: `<p>Hi</p><a href="${UNSUBSCRIBE_PLACEHOLDER}">Unsubscribe</a>`,
    status: "SENDING",
    attempts: 1,
    ...overrides,
  };
}

function fakeProvider(outcome: Awaited<ReturnType<EmailProvider["send"]>>) {
  const sent: OutboundEmail[] = [];
  const provider: EmailProvider = { name: "fake", isConfigured: () => true, send: vi.fn(async (e: OutboundEmail) => (sent.push(e), outcome)) };
  return { provider, sent };
}

beforeEach(() => {
  db.messages.clear();
  db.suppressed.clear();
});

describe("email sending", () => {
  it("marks SENT only with a provider message id, and personalises the unsubscribe link + headers", async () => {
    db.messages.set("m1", message());
    const { provider, sent } = fakeProvider({ ok: true, providerMessageId: "re_123" });
    expect(await sendOne("m1", provider, 4)).toBe("sent");
    const row = db.messages.get("m1")!;
    expect(row).toMatchObject({ status: "SENT", providerMessageId: "re_123" });
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(sent[0].idempotencyKey).toBe("campaign:c1:a@x.com");
    expect(sent[0].html).not.toContain(UNSUBSCRIBE_PLACEHOLDER);
    expect(sent[0].html).toMatch(/\/unsubscribe\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    expect(sent[0].headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("requeues transient failures with backoff and never marks them sent", async () => {
    db.messages.set("m1", message({ attempts: 1 }));
    const { provider } = fakeProvider({ ok: false, transient: true, error: "rate_limit_exceeded", statusCode: 429 });
    expect(await sendOne("m1", provider, 4)).toBe("retried");
    const row = db.messages.get("m1")!;
    expect(row.status).toBe("QUEUED");
    expect(row.sentAt).toBeUndefined();
    expect((row.nextAttemptAt as Date).getTime()).toBeGreaterThan(Date.now());
  });

  it("fails permanently on a non-transient error or when attempts are exhausted", async () => {
    db.messages.set("m1", message());
    expect(await sendOne("m1", fakeProvider({ ok: false, transient: false, error: "validation_error" }).provider, 4)).toBe("failed");
    expect(db.messages.get("m1")!.status).toBe("FAILED");

    db.messages.set("m2", message({ id: "m2", attempts: 4 }));
    expect(await sendOne("m2", fakeProvider({ ok: false, transient: true, error: "503" }).provider, 4)).toBe("failed");
  });

  it("does not call the provider for a suppressed address", async () => {
    db.messages.set("m1", message());
    db.suppressed.set("a@x.com", { scope: "MARKETING" });
    const { provider } = fakeProvider({ ok: true, providerMessageId: "x" });
    expect(await sendOne("m1", provider, 4)).toBe("cancelled");
    expect(provider.send).not.toHaveBeenCalled();
    expect(db.messages.get("m1")!.status).toBe("CANCELLED");
  });

  it("a marketing-only unsubscribe still allows SERVICE mail", async () => {
    db.messages.set("m1", message({ purpose: "SERVICE" }));
    db.suppressed.set("a@x.com", { scope: "MARKETING" });
    expect(await sendOne("m1", fakeProvider({ ok: true, providerMessageId: "x" }).provider, 4)).toBe("sent");
  });

  it("refuses to send an unresolved {{placeholder}}", async () => {
    db.messages.set("m1", message({ subject: "Hi {{lead_name}}" }));
    const { provider } = fakeProvider({ ok: true, providerMessageId: "x" });
    expect(await sendOne("m1", provider, 4)).toBe("failed");
    expect(provider.send).not.toHaveBeenCalled();
  });

  it("skips rows another worker already finished (not SENDING)", async () => {
    db.messages.set("m1", message({ status: "SENT" }));
    const { provider } = fakeProvider({ ok: true, providerMessageId: "x" });
    expect(await sendOne("m1", provider, 4)).toBe("cancelled");
    expect(provider.send).not.toHaveBeenCalled();
  });
});

describe("Resend adapter", () => {
  const email: OutboundEmail = { from: "R1 <a@b.co>", to: "c@d.co", subject: "s", html: "<p>h</p>", idempotencyKey: "k1", tags: { campaign_id: "c-1" } };

  it("returns accepted only with an id and forwards the idempotency key", async () => {
    const send = vi.fn(async () => ({ data: { id: "re_1" }, error: null }));
    const p = createResendProvider(() => ({ emails: { send } }) as never);
    expect(await p.send(email)).toEqual({ ok: true, providerMessageId: "re_1" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "c@d.co" }), { idempotencyKey: "k1" });
  });

  it("maps provider errors to transient/permanent", async () => {
    const rate = createResendProvider(() => ({ emails: { send: async () => ({ data: null, error: { name: "rate_limit_exceeded", message: "slow down", statusCode: 429 } }) } }) as never);
    expect(await rate.send(email)).toMatchObject({ ok: false, transient: true });
    const bad = createResendProvider(() => ({ emails: { send: async () => ({ data: null, error: { name: "validation_error", message: "bad from", statusCode: 422 } }) } }) as never);
    expect(await bad.send(email)).toMatchObject({ ok: false, transient: false });
    const noId = createResendProvider(() => ({ emails: { send: async () => ({ data: {}, error: null }) } }) as never);
    expect((await noId.send(email)).ok).toBe(false);
  });

  it("reports not configured without throwing", async () => {
    const p = createResendProvider(() => null);
    expect(p.isConfigured()).toBe(false);
    expect(await p.send(email)).toMatchObject({ ok: false, transient: false });
  });
});
