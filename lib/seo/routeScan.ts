import "server-only";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Lists every page route in app/ by reading the page.tsx files — the ground
 * truth of what exists on the site, used by /seo-pages to spot public routes
 * that are missing from the SEO inventory (lib/seo/inventory.ts).
 *
 * In production the app/ sources are bundled with this route via
 * `outputFileTracingIncludes` in next.config.ts; if they're ever missing the
 * scan just returns [] and the page says so.
 */

export type RouteArea = "public" | "utility" | "signed-in" | "internal";

export type ScannedRoute = {
  /** URL pattern, e.g. /online-tuition/[slug] */
  route: string;
  /** Has a [param] segment — one template that renders many URLs. */
  dynamic: boolean;
  area: RouteArea;
};

/** Top-level segments that belong to logged-in apps, not the public website. */
const SIGNED_IN = new Set(["admin", "mentor", "student", "parent", "session", "demo-room", "payments", "assessment"]);
/** Never meant for search at all. */
const INTERNAL = new Set(["seo-pages", "og"]);
const WRITER_STUDIO = ["/write/dashboard", "/write/new", "/write/posts", "/write/profile"];
/** Public but functional (forms, auth, checkout, pagination) — deliberately not search targets. */
const UTILITY = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/apply",
  "/enroll",
  "/book",
  "/write/apply",
  "/blog/page",
];

export function scanAppRoutes(): ScannedRoute[] {
  const root = path.join(process.cwd(), "app");
  const found: ScannedRoute[] = [];

  function walk(dir: string, segments: string[]) {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    if (entries.includes("page.tsx") || entries.includes("page.ts")) {
      const route = "/" + segments.join("/");
      found.push({ route: route === "/" ? "/" : route, dynamic: segments.some((s) => s.startsWith("[")), area: areaOf(route) });
    }
    for (const name of entries) {
      const full = path.join(dir, name);
      let isDir = false;
      try {
        isDir = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (!isDir) continue;
      if (name === "api" || name.startsWith("_") || name.startsWith("@") || name === "node_modules") continue;
      // (group) folders don't appear in the URL.
      const next = name.startsWith("(") && name.endsWith(")") ? segments : [...segments, name];
      walk(full, next);
    }
  }

  walk(root, []);
  return found.sort((a, b) => a.route.localeCompare(b.route));
}

function areaOf(route: string): RouteArea {
  const top = route.split("/")[1] ?? "";
  if (INTERNAL.has(top)) return "internal";
  if (SIGNED_IN.has(top)) return "signed-in";
  if (WRITER_STUDIO.some((p) => route === p || route.startsWith(`${p}/`))) return "signed-in";
  if (UTILITY.some((p) => route === p || route.startsWith(`${p}/`))) return "utility";
  return "public";
}

/** Does a concrete path match a route pattern like /learn/[subject]/[concept]? */
export function matchesRoute(pathname: string, route: string): boolean {
  const a = pathname.split("/").filter(Boolean);
  const b = route.split("/").filter(Boolean);
  if (b.some((s) => s.startsWith("[..."))) {
    const fixed = b.findIndex((s) => s.startsWith("[..."));
    return a.length >= fixed && b.slice(0, fixed).every((s, i) => s.startsWith("[") || s === a[i]);
  }
  return a.length === b.length && b.every((s, i) => s.startsWith("[") || s === a[i]);
}
