import { NextRequest, NextResponse } from "next/server";
import { verifySvixSignature } from "@/lib/communication/webhookSignature";
import { applyProviderEvent, type ProviderEvent } from "@/lib/communication/webhooks.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resend webhook (Dashboard → Webhooks → https://<site>/api/webhooks/resend,
 * events: email.*). Signature-verified with RESEND_WEBHOOK_SECRET; the
 * delivery id (svix-id) dedupes retries.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 });
  const payload = await request.text();
  const id = request.headers.get("svix-id");
  const ok = verifySvixSignature({
    payload,
    id,
    timestamp: request.headers.get("svix-timestamp"),
    signatureHeader: request.headers.get("svix-signature"),
    secret,
  });
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  try {
    const body = JSON.parse(payload) as { type: string; created_at: string; data: ProviderEvent["data"] };
    const result = await applyProviderEvent({ providerEventId: id!, type: body.type, createdAt: body.created_at, data: body.data ?? {} });
    return NextResponse.json({ result });
  } catch (error) {
    console.error("[webhooks/resend] failed", error);
    // 500 → Resend retries; the dedupe key makes the retry safe.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
