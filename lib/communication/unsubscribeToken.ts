import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signed, non-expiring unsubscribe tokens: base64url({e,m}) + "." + HMAC.
 * Non-expiring on purpose — an unsubscribe link in an old email must still
 * work (CAN-SPAM / Gmail bulk-sender rules). The signature stops anyone
 * unsubscribing an address they don't control.
 */
function secret(): string {
  const s = process.env.UNSUBSCRIBE_SECRET || process.env.WEBSITE_WEBHOOK_SECRET || process.env.CRON_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("UNSUBSCRIBE_SECRET is not set");
    return "dev-only-unsubscribe-secret";
  }
  return s;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

function sign(payload: string, key = secret()): string {
  return createHmac("sha256", key).update(`unsubscribe:${payload}`).digest("base64url").slice(0, 32);
}

export function createUnsubscribeToken(email: string, messageId?: string | null, key?: string): string {
  const payload = b64(JSON.stringify({ e: email.trim().toLowerCase(), m: messageId ?? undefined }));
  return `${payload}.${sign(payload, key)}`;
}

export function verifyUnsubscribeToken(token: string, key?: string): { email: string; messageId: string | null } | null {
  const [payload, sig] = (token ?? "").split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { e?: string; m?: string };
    if (!data.e || typeof data.e !== "string") return null;
    return { email: data.e, messageId: typeof data.m === "string" ? data.m : null };
  } catch {
    return null;
  }
}
