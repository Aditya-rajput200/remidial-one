// Runtime URL redirects (UrlRedirect table) — managed at /admin/redirects,
// applied by proxy.ts, written automatically when a live URL changes.
//
// Deliberately no "server-only" import: proxy.ts (Node runtime, not a React
// server component) imports the lookup. Everything here is still server code.

import { prisma } from "@/lib/db/prisma";
import { SITE_URL } from "@/lib/seo";
import { seoRedirects } from "@/lib/seo/redirects";

export type RedirectStatus = 301 | 302;

export type RedirectTarget = { id: string; destination: string; statusCode: RedirectStatus };

/** Paths that must never be redirected away (app internals and signed-in areas). */
const RESERVED_PREFIXES = ["/api", "/_next", "/admin", "/student", "/mentor", "/parent", "/session", "/seo-pages", "/login"];

// ---------------------------------------------------------------------------
// Normalisation + validation

/**
 * "/Blog/Old-Post/?utm=x#h" → "/Blog/Old-Post". Accepts a full URL on this
 * site too. Returns null when it isn't a usable site path.
 */
export function normalizeSourcePath(input: string): string | null {
  let raw = input.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const site = new URL(SITE_URL);
      const sameSite = url.hostname.replace(/^www\./, "") === site.hostname.replace(/^www\./, "");
      if (!sameSite) return null;
      raw = url.pathname;
    } catch {
      return null;
    }
  }
  raw = raw.split("#")[0].split("?")[0];
  if (!raw.startsWith("/")) raw = `/${raw}`;
  raw = raw.replace(/\/{2,}/g, "/");
  if (raw.length > 1) raw = raw.replace(/\/+$/, "");
  try {
    raw = decodeURI(raw);
  } catch {
    // keep as typed
  }
  return raw.length > 0 && raw.length <= 500 ? raw : null;
}

/** A site path (normalised like a source, but may keep ?query/#hash) or an absolute http(s) URL. */
export function normalizeDestination(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const site = new URL(SITE_URL);
      if (url.hostname.replace(/^www\./, "") === site.hostname.replace(/^www\./, "")) {
        return `${normalizeSourcePath(url.pathname) ?? "/"}${url.search}${url.hash}`;
      }
      return url.toString();
    } catch {
      return null;
    }
  }
  const [beforeHash, hash = ""] = raw.split("#");
  const [path, query = ""] = beforeHash.split("?");
  const clean = normalizeSourcePath(path);
  if (!clean) return null;
  return `${clean}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

function destinationPath(destination: string): string | null {
  if (/^https?:\/\//i.test(destination)) return null; // external
  return normalizeSourcePath(destination);
}

export function isReservedPath(path: string): boolean {
  return RESERVED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) || path === "/";
}

// ---------------------------------------------------------------------------
// Lookup for proxy.ts — cached per server instance, refreshed every minute.

const CACHE_TTL_MS = 60_000;
let cache: { at: number; map: Map<string, RedirectTarget> } | null = null;
let loading: Promise<Map<string, RedirectTarget>> | null = null;

async function loadMap(): Promise<Map<string, RedirectTarget>> {
  try {
    const rows = await prisma.urlRedirect.findMany({
      where: { active: true },
      select: { id: true, source: true, destination: true, statusCode: true },
    });
    return new Map(
      rows.map((r) => [r.source, { id: r.id, destination: r.destination, statusCode: r.statusCode === 302 ? 302 : 301 }]),
    );
  } catch (error) {
    // Table not migrated yet, or the DB is briefly unreachable: never take
    // the site down over redirects — just serve pages normally.
    if (process.env.NODE_ENV !== "production") console.warn("[redirects] lookup unavailable:", (error as Error).message);
    return new Map();
  }
}

export async function getRedirectMap(): Promise<Map<string, RedirectTarget>> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.map;
  loading ??= loadMap().then((map) => {
    cache = { at: Date.now(), map };
    loading = null;
    return map;
  });
  return loading;
}

/** Call after any change so this instance picks it up immediately (others within a minute). */
export function clearRedirectCache() {
  cache = null;
}

export async function findRedirect(pathname: string): Promise<RedirectTarget | null> {
  const path = normalizeSourcePath(pathname);
  if (!path) return null;
  const map = await getRedirectMap();
  return map.get(path) ?? null;
}

export async function recordRedirectHit(id: string) {
  try {
    await prisma.urlRedirect.update({ where: { id }, data: { hits: { increment: 1 }, lastHitAt: new Date() } });
  } catch {
    // best-effort counter
  }
}

/** Active redirect sources — so sitemaps never list a URL that redirects. */
export async function activeRedirectSources(): Promise<Set<string>> {
  return new Set((await getRedirectMap()).keys());
}

// ---------------------------------------------------------------------------
// Writes

export class RedirectValidationError extends Error {}

const STATIC_SOURCES = new Set(seoRedirects.map((r) => r.source));

/**
 * Validates a manual redirect. Rejects reserved paths, self-redirects, loops
 * (A→B while B→A) and sources already owned by a hard-coded redirect.
 */
export async function validateRedirect(input: {
  source: string;
  destination: string;
  statusCode: number;
  ignoreId?: string;
}): Promise<{ source: string; destination: string; statusCode: RedirectStatus }> {
  const source = normalizeSourcePath(input.source);
  if (!source) throw new RedirectValidationError("Enter the old URL as a path on this site, e.g. /blog/old-post.");
  if (isReservedPath(source)) throw new RedirectValidationError(`${source} can't be redirected (home page or app area).`);
  if (STATIC_SOURCES.has(source)) {
    throw new RedirectValidationError(`${source} already has a built-in redirect (lib/seo/redirects.ts).`);
  }

  const destination = normalizeDestination(input.destination);
  if (!destination) throw new RedirectValidationError("Enter the new URL as a path (/blog/new-post) or a full https:// address.");
  const destPath = destinationPath(destination);
  if (destPath === source) throw new RedirectValidationError("The old and new URL are the same.");

  if (input.statusCode !== 301 && input.statusCode !== 302) {
    throw new RedirectValidationError("Type must be 301 (permanent) or 302 (temporary).");
  }

  if (destPath) {
    // Loop check: follow the chain from the destination; it must never come back.
    const all = await prisma.urlRedirect.findMany({ where: { active: true }, select: { id: true, source: true, destination: true } });
    const bySource = new Map(all.filter((r) => r.id !== input.ignoreId).map((r) => [r.source, r.destination]));
    let cursor: string | null = destPath;
    for (let i = 0; i < 20 && cursor; i += 1) {
      if (cursor === source) throw new RedirectValidationError("That would create a redirect loop.");
      const next = bySource.get(cursor);
      cursor = next ? destinationPath(next) : null;
    }
  }

  return { source, destination, statusCode: input.statusCode };
}

/**
 * A live URL changed (e.g. a published post's slug was edited). Keeps the old
 * URL working and the redirect table clean:
 *  1. A redirect sitting ON the new URL is removed — that URL is a live page now.
 *  2. Redirects that pointed at the old URL now point straight at the new one
 *     (no chains: A→old→new becomes A→new).
 *  3. old → new is saved as a 301 (replacing any previous rule for the old URL).
 */
export async function recordUrlChange(oldUrl: string, newUrl: string, actorId?: string | null, note?: string) {
  const from = normalizeSourcePath(oldUrl);
  const to = normalizeSourcePath(newUrl);
  if (!from || !to || from === to) return;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.urlRedirect.deleteMany({ where: { source: to } });
      await tx.urlRedirect.updateMany({ where: { destination: from }, data: { destination: to } });
      await tx.urlRedirect.upsert({
        where: { source: from },
        create: {
          source: from,
          destination: to,
          statusCode: 301,
          kind: "AUTO_URL_CHANGE",
          note: note ?? "URL changed",
          createdById: actorId ?? null,
        },
        update: { destination: to, statusCode: 301, active: true, kind: "AUTO_URL_CHANGE", note: note ?? "URL changed" },
      });
    });
  } catch (error) {
    // Never fail the content save over this (e.g. migration not applied yet).
    console.error("[redirects] could not record URL change", from, "→", to, error);
  } finally {
    clearRedirectCache();
  }
}

/**
 * A page just went live at `url` — drop any runtime redirect sitting on that
 * path, or visitors would be bounced away from the new page.
 */
export async function releasePathForLivePage(url: string) {
  const path = normalizeSourcePath(url);
  if (!path) return;
  try {
    const { count } = await prisma.urlRedirect.deleteMany({ where: { source: path } });
    if (count) clearRedirectCache();
  } catch {
    // migration not applied yet — nothing to release
  }
}
