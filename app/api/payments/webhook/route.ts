import { NextRequest, NextResponse } from "next/server";
import { handleRazorpayWebhook } from "@/lib/payments/webhook";
import { isRazorpayWebhookConfigured } from "@/lib/payments/razorpay";

// node:crypto for the HMAC check — be explicit rather than relying on the
// default runtime staying nodejs.
export const runtime = "nodejs";
// Never cache or pre-render a webhook.
export const dynamic = "force-dynamic";

/**
 * Razorpay webhook. Public by necessity — Razorpay has no session — and
 * authenticated by HMAC signature instead, over the RAW body bytes.
 *
 * `request.text()` is deliberate: `request.json()` would hand back a parsed
 * object whose re-serialisation has different whitespace and key order, and
 * the signature would never match.
 *
 * No rate limit here on purpose. The in-memory limiter in lib/security is
 * per-instance and would be ineffective on serverless while risking the drop
 * of legitimate provider retries; the real protections are that an unverified
 * payload is never persisted and never acted on (see lib/payments/webhook.ts).
 */
export async function POST(request: NextRequest) {
  if (!isRazorpayWebhookConfigured()) {
    // 503 so Razorpay retries once the secret is set, rather than treating a
    // misconfiguration as a permanent rejection.
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const result = await handleRazorpayWebhook({
    rawBody,
    signature: request.headers.get("x-razorpay-signature"),
    eventId: request.headers.get("x-razorpay-event-id"),
  });

  return NextResponse.json(result.body, { status: result.status });
}
