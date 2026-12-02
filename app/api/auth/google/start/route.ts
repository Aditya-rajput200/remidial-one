import { NextRequest, NextResponse } from "next/server";
import {
  buildGoogleAuthRequest,
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_TTL_SECONDS,
  isGoogleAuthConfigured,
  type GoogleFlow,
} from "@/lib/auth/google";

// Step 1 of "Continue with Google". Remembers a CSRF state + PKCE verifier
// (and which flow started it) in a short-lived httpOnly cookie, then hands
// off to Google.
//   ?flow=writer (default) — /write: sign in or apply as a blog writer
//   ?flow=login            — /login: sign in to an existing account
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const flow: GoogleFlow = params.get("flow") === "login" ? "login" : "writer";

  if (!isGoogleAuthConfigured()) {
    const back = flow === "login" ? "/login" : "/write";
    return NextResponse.redirect(new URL(`${back}?error=google_not_configured`, request.url));
  }

  const { url, cookieValue } = buildGoogleAuthRequest(flow, params.get("next"), request.nextUrl.origin);
  const response = NextResponse.redirect(url);
  response.cookies.set(GOOGLE_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax so the cookie survives the top-level redirect back from Google.
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: GOOGLE_STATE_TTL_SECONDS,
  });
  return response;
}
