import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { findRedirect, recordRedirectHit } from "@/lib/seo/urlRedirects";

// 1. Cheap, cookie-presence-only gate for protected areas. This intentionally
//    does NOT hit the database — full session validation, role checks, and
//    permission checks happen in each page/route handler via lib/auth/rbac.ts.
// 2. Runtime redirects (UrlRedirect table, /admin/redirects): an in-memory
//    map refreshed once a minute per server instance, so a lookup is a Map
//    get, not a query. Hard-coded redirects in next.config.ts run earlier
//    and win.
const PROTECTED_PREFIXES = ["/student", "/mentor", "/parent", "/admin"];

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (isProtected) {
    if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const hit = await findRedirect(pathname);
    if (hit) {
      const target = /^https?:\/\//i.test(hit.destination) ? new URL(hit.destination) : new URL(hit.destination, request.url);
      // Carry campaign/query params across unless the rule sets its own.
      if (!target.search && request.nextUrl.search) target.search = request.nextUrl.search;
      event.waitUntil(recordRedirectHit(hit.id));
      return NextResponse.redirect(target, hit.statusCode);
    }
  }

  return NextResponse.next();
}

export const config = {
  // Everything except API routes, Next internals and files with an extension
  // (images, fonts, sitemap.xml, robots.txt…).
  matcher: ["/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
