import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applyUnsubscribe, maskEmail } from "@/lib/communication/unsubscribe.server";
import { checkRateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/**
 * Public unsubscribe endpoint.
 *  - RFC 8058 one-click: POST ?t=<token> with body "List-Unsubscribe=One-Click"
 *    (what Gmail/Yahoo send from the inbox button).
 *  - The /unsubscribe/[token] page: POST JSON { token, scope }.
 * Tokens are HMAC-signed, so only the recipient's own link works.
 */
export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`unsub:${ip}`, 60, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const queryToken = request.nextUrl.searchParams.get("t");
  try {
    if (queryToken) {
      const email = await applyUnsubscribe(queryToken, "MARKETING", "one-click");
      if (!email) return NextResponse.json({ error: "Invalid link" }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
    const body = z.object({ token: z.string().min(10).max(2000), scope: z.enum(["MARKETING", "ALL"]).default("MARKETING") }).parse(await request.json());
    const email = await applyUnsubscribe(body.token, body.scope, "link");
    if (!email) return NextResponse.json({ error: "This unsubscribe link isn't valid." }, { status: 400 });
    return NextResponse.json({ ok: true, email: maskEmail(email), scope: body.scope });
  } catch (error) {
    console.error("[unsubscribe] failed", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
