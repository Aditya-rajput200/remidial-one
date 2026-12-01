import { after, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isBotUserAgent } from "@/lib/analytics/visitors/classify";
import { collectPayload } from "@/lib/analytics/visitors/events";
import { geoFromHeaders, purgeExpiredAnalytics, recordEvents } from "@/lib/analytics/visitors/collect";

// Beacon endpoint for the marketing-site visitor tracker
// (components/analytics/VisitorTracker.tsx). Public and unauthenticated, so it
// is defensive: same-origin only, bots dropped, rate-limited per IP and per
// visitor, and it always answers 204 so a sender learns nothing about what
// was accepted. The database work runs after the response via after().

const NO_CONTENT = () => new Response(null, { status: 204 });
const MAX_BODY_BYTES = 8 * 1024;

/** Requests carrying these never get recorded (Do-Not-Track / Global Privacy Control). */
function optedOut(request: NextRequest): boolean {
  return request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1";
}

function sameOrigin(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

// Local dev shares the live Neon database, so dev traffic would pollute real
// analytics. Set ANALYTICS_IN_DEV=1 to record while working on this feature.
const RECORDING_ENABLED = process.env.NODE_ENV === "production" || process.env.ANALYTICS_IN_DEV === "1";

export async function POST(request: NextRequest) {
  if (!RECORDING_ENABLED) return NO_CONTENT();
  try {
    const userAgent = request.headers.get("user-agent") ?? "";
    if (optedOut(request) || !sameOrigin(request) || isBotUserAgent(userAgent)) return NO_CONTENT();

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    if (!checkRateLimit(`collect:ip:${ip}`, 120, 60_000)) return NO_CONTENT();

    const raw = await request.text();
    if (!raw || raw.length > MAX_BODY_BYTES) return NO_CONTENT();
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return NO_CONTENT();
    }
    const parsed = collectPayload.safeParse(json);
    if (!parsed.success) return NO_CONTENT();

    const visitorHash = parsed.data.e.find((event) => event.t === "pv")?.v;
    if (visitorHash && !checkRateLimit(`collect:v:${visitorHash}`, 60, 60_000)) return NO_CONTENT();

    const ctx = {
      userAgent: userAgent.slice(0, 500),
      ownHost: request.headers.get("host"),
      geo: geoFromHeaders(request.headers),
      now: new Date(),
    };
    after(async () => {
      try {
        await recordEvents(parsed.data.e, ctx);
        if (Math.random() < 1 / 500) await purgeExpiredAnalytics(ctx.now);
      } catch (error) {
        // Analytics must never surface as a user-facing failure.
        console.error("[analytics] collect failed", error);
      }
    });
  } catch (error) {
    console.error("[analytics] collect rejected", error);
  }
  return NO_CONTENT();
}
