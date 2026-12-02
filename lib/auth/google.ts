import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { appUrl } from "@/lib/email/app-url";

/**
 * "Sign in with Google" over plain HTTP (OAuth 2.0 authorization code + PKCE,
 * OpenID Connect) — no SDK, same approach as the Razorpay integration.
 *
 * Used by the blog writer studio (/write). The flow:
 *   /api/auth/google/start    -> sets a short-lived state cookie, redirects to Google
 *   /api/auth/google/callback -> checks state, swaps the code for an ID token,
 *                                verifies it against Google's JWKS, signs the user in
 *
 * Needs GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET, and the redirect URI
 * `${NEXT_PUBLIC_APP_URL}/api/auth/google/callback` registered on the OAuth
 * client in Google Cloud Console.
 */

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export const GOOGLE_STATE_COOKIE = "r1_google_oauth";
export const GOOGLE_STATE_TTL_SECONDS = 10 * 60;

export function isGoogleAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/**
 * Must match a URI registered on the Google OAuth client, and be identical in
 * the start and callback steps. Order: GOOGLE_REDIRECT_URI override; in dev,
 * the origin being browsed (so localhost works even when .env points
 * NEXT_PUBLIC_APP_URL at production); otherwise NEXT_PUBLIC_APP_URL.
 */
export function googleRedirectUri(requestOrigin?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  if (process.env.NODE_ENV !== "production" && requestOrigin) return `${requestOrigin}/api/auth/google/callback`;
  return appUrl("/api/auth/google/callback");
}

function base64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Only same-site paths under /write may be used as the post-login target. */
export function safeWriterNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/write") || raw.startsWith("//") || raw.includes("\\")) return "/write";
  return raw;
}

/**
 * Any same-site path, or null. Used for the main /login flow, where the
 * target is the page the user was bounced from (?redirect=).
 */
export function safeLoginNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  return raw;
}

/**
 * writer: /write — signs in OR creates a WRITER account (the application flow).
 * login:  /login — signs in existing accounts only; never creates one.
 */
export type GoogleFlow = "writer" | "login";

export type GoogleOAuthState = { state: string; verifier: string; flow: GoogleFlow; next: string | null };

function normalizeNext(flow: GoogleFlow, next: string | null | undefined): string | null {
  return flow === "writer" ? safeWriterNext(next) : safeLoginNext(next);
}

/** Builds the Google consent URL plus the state we must remember in a cookie. */
export function buildGoogleAuthRequest(
  flow: GoogleFlow,
  next: string | null,
  requestOrigin?: string,
): { url: string; cookieValue: string } {
  const state = base64url(randomBytes(24));
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(requestOrigin),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  const payload: GoogleOAuthState = { state, verifier, flow, next: normalizeNext(flow, next) };
  return {
    url: `${AUTH_ENDPOINT}?${params.toString()}`,
    cookieValue: Buffer.from(JSON.stringify(payload)).toString("base64url"),
  };
}

export function parseStateCookie(raw: string | undefined): GoogleOAuthState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<GoogleOAuthState>;
    if (typeof parsed.state !== "string" || typeof parsed.verifier !== "string") return null;
    const flow: GoogleFlow = parsed.flow === "login" ? "login" : "writer";
    return { state: parsed.state, verifier: parsed.verifier, flow, next: normalizeNext(flow, parsed.next) };
  } catch {
    return null;
  }
}

export type GoogleIdentity = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
};

/** Exchanges the authorization code and returns the verified ID-token claims. */
export async function exchangeGoogleCode(code: string, verifier: string, requestOrigin?: string): Promise<GoogleIdentity> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(requestOrigin),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status})`);
  }
  const body = (await res.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("Google token response had no id_token");

  const { payload } = await jwtVerify(body.id_token, JWKS, {
    issuer: GOOGLE_ISSUERS,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
    throw new Error("Google ID token is missing sub/email");
  }

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase().trim(),
    emailVerified: payload.email_verified === true || payload.email_verified === "true",
    name: typeof payload.name === "string" ? payload.name : null,
    picture: typeof payload.picture === "string" ? payload.picture : null,
  };
}
