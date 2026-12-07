import { createHmac, timingSafeEqual } from "crypto";

/**
 * Svix-style webhook verification (what Resend uses): HMAC-SHA256 over
 * "{svix-id}.{svix-timestamp}.{raw body}" with the base64 secret after
 * "whsec_". Rejects stale timestamps to stop replays.
 */
export function verifySvixSignature(input: {
  payload: string;
  id: string | null;
  timestamp: string | null;
  signatureHeader: string | null;
  secret: string;
  now?: number;
  toleranceSec?: number;
}): boolean {
  const { payload, id, timestamp, signatureHeader, secret } = input;
  if (!id || !timestamp || !signatureHeader || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor((input.now ?? Date.now()) / 1000);
  if (Math.abs(nowSec - ts) > (input.toleranceSec ?? 300)) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${payload}`).digest("base64");
  const expectedBuf = Buffer.from(expected);
  return signatureHeader.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig);
    return given.length === expectedBuf.length && timingSafeEqual(given, expectedBuf);
  });
}

/** Test helper / documentation of the scheme. */
export function signSvix(payload: string, id: string, timestamp: string, secret: string): string {
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${payload}`).digest("base64")}`;
}
