import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { exchangeGoogleCode, GOOGLE_STATE_COOKIE, parseStateCookie, type GoogleFlow } from "@/lib/auth/google";
import { createSession } from "@/lib/auth/session.server";
import { hashPassword } from "@/lib/auth/password";
import { generateRawToken } from "@/lib/auth/tokens";
import { dashboardPathForRole, type Role as ClientRole } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/log";
import { checkRateLimit } from "@/lib/security/rate-limit";

// Roles that may sign in with Google. Staff accounts (admins, counsellors,
// content managers, …) are refused on both flows: they keep their password
// login, so a compromised Google account can never become a way into the
// admin panel.
const GOOGLE_SIGNIN_ROLES = new Set(["WRITER", "STUDENT", "MENTOR", "PARENT"]);

function errorPage(flow: GoogleFlow) {
  return flow === "login" ? "/login" : "/write";
}

function fail(request: NextRequest, flow: GoogleFlow, code: string) {
  const response = NextResponse.redirect(new URL(`${errorPage(flow)}?error=${code}`, request.url));
  response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });
  return response;
}

function sameState(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const stored = parseStateCookie(request.cookies.get(GOOGLE_STATE_COOKIE)?.value);
  const flow: GoogleFlow = stored?.flow ?? "writer";

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!checkRateLimit(`google-callback:ip:${ip}`, 30, 15 * 60 * 1000)) return fail(request, flow, "rate_limited");

  if (params.get("error")) return fail(request, flow, "google_cancelled");

  const code = params.get("code");
  const state = params.get("state");
  if (!stored || !code || !state || !sameState(stored.state, state)) return fail(request, flow, "invalid_state");

  let identity;
  try {
    identity = await exchangeGoogleCode(code, stored.verifier, request.nextUrl.origin);
  } catch (error) {
    console.error("[google-auth] code exchange failed", error);
    return fail(request, flow, "google_failed");
  }
  if (!identity.emailVerified) return fail(request, flow, "email_unverified");

  const linked = await prisma.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider: "google", providerAccountId: identity.sub } },
    include: { user: true },
  });

  let user = linked?.user ?? (await prisma.user.findUnique({ where: { email: identity.email } }));
  let created = false;

  if (user) {
    if (!GOOGLE_SIGNIN_ROLES.has(user.role)) return fail(request, flow, "staff_account");
    if (user.status === "SUSPENDED" || user.status === "DISABLED") return fail(request, flow, "suspended");
    if (!linked) {
      await prisma.oAuthAccount.create({
        data: { provider: "google", providerAccountId: identity.sub, userId: user.id, email: identity.email },
      });
    }
    // Google has just proven ownership of the address (same effect as the
    // verify-email link).
    if (!user.emailVerifiedAt || user.status === "PENDING_VERIFICATION") {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: user.emailVerifiedAt ?? new Date(), status: "ACTIVE" },
      });
    }
  } else if (flow === "login") {
    // The login screen never creates accounts: a student/parent/teacher
    // account needs the role and details the signup form collects.
    const response = NextResponse.redirect(
      new URL(`/login?error=google_no_account&email=${encodeURIComponent(identity.email)}`, request.url),
    );
    response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });
    return response;
  } else {
    // New writer. The password is random and never shown: Google is the way
    // in (they can still set one later through "forgot password").
    user = await prisma.user.create({
      data: {
        email: identity.email,
        name: identity.name?.trim() || identity.email.split("@")[0],
        avatarUrl: identity.picture,
        passwordHash: await hashPassword(generateRawToken()),
        role: "WRITER",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        oauthAccounts: {
          create: { provider: "google", providerAccountId: identity.sub, email: identity.email },
        },
      },
    });
    created = true;
  }

  await createSession(user.id);
  await recordAuditLog({
    actorId: user.id,
    action: created ? "WRITER_SIGNUP_GOOGLE" : "LOGIN_GOOGLE",
    resourceType: "User",
    resourceId: user.id,
    metadata: { flow },
    ip,
  }).catch(() => {});

  const destination =
    flow === "writer"
      ? (stored.next ?? "/write")
      : (stored.next ?? dashboardPathForRole(user.role.toLowerCase() as ClientRole));
  const response = NextResponse.redirect(new URL(destination, request.url));
  response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });
  return response;
}
