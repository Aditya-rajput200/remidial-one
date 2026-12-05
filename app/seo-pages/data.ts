import "server-only";
import { prisma } from "@/lib/db/prisma";
import { SITE_URL } from "@/lib/seo";
import { gatedInventory } from "@/lib/seo/inventory";
import { seoRedirects, isRedirectedPath } from "@/lib/seo/redirects";
import { matchesRoute, scanAppRoutes } from "@/lib/seo/routeScan";
import type { SeoPagesData } from "./SeoPagesExplorer";

/** Families generated from data registries (one template → many URLs). */
const PROGRAMMATIC_FAMILIES = new Set([
  "tuition-subject",
  "tuition-class",
  "tuition-board",
  "tuition-class-subject",
  "tuition-board-class-subject",
  "tuition-city",
  "home-tuition",
  "exam",
  "learn-subject",
  "learn-concept",
  "learn-chapter",
  "skills",
  "mentor-profile",
  "job-posting",
]);

/** Everything /seo-pages shows. Caller is responsible for access control. */
const HUB_PATHS = new Set(["/skills", "/learn", "/online-tuition", "/classes"]);

export async function buildSeoPagesData(): Promise<SeoPagesData> {
  const inventory = gatedInventory();

  const [posts, authors] = await Promise.all([
    prisma.blogPost.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        category: true,
        publishedAt: true,
        updatedAt: true,
        author: { select: { name: true, writerProfile: { select: { displayName: true } } } },
      },
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
    }),
    prisma.writerProfile.findMany({
      where: { status: "APPROVED" },
      select: {
        slug: true,
        displayName: true,
        user: { select: { _count: { select: { blogPostsAuthored: { where: { status: "PUBLISHED" } } } } } },
      },
      orderBy: { displayName: "asc" },
    }),
  ]);

  // Runtime redirects (/admin/redirects) — empty until the migration is applied.
  const runtimeRedirects = await prisma.urlRedirect
    .findMany({ orderBy: { createdAt: "desc" }, select: { source: true, destination: true, statusCode: true, kind: true, active: true, hits: true } })
    .catch(() => []);

  const routes = scanAppRoutes();
  const inventoryPaths = inventory.map((p) => p.path);
  const blogPaths = posts.filter((p) => p.status === "PUBLISHED").map((p) => `/blog/${p.slug}`);
  const authorPaths = authors.map((a) => `/blog/authors/${a.slug}`);
  const knownPaths = [...inventoryPaths, ...blogPaths, ...authorPaths];

  return {
    siteUrl: SITE_URL,
    generatedAt: new Date().toISOString(),
    pages: inventory.map((p) => ({
      path: p.path,
      title: p.title,
      description: p.description,
      family: p.family,
      // Hubs share a family with their generated children but are hand-built.
      programmatic: PROGRAMMATIC_FAMILIES.has(p.family) && !HUB_PATHS.has(p.path),
      sitemap: p.sitemap,
      primaryKeyword: p.primaryKeyword ?? null,
      intent: p.intent,
      priority: p.priority,
      lastModified: p.lastModified,
      words: p.signals?.words ?? null,
      sections: p.signals?.sections ?? [],
      internalLinks: p.signals?.internalLinks ?? null,
      leadForm: p.signals?.leadForm ?? null,
      enforcement: p.enforcement,
      indexable: p.verdict.indexable,
      failures: p.verdict.failures.map((f) => ({ message: f.message, blocking: f.blocking })),
      pending: p.verdict.pending.map((f) => f.message),
    })),
    posts: posts.map((p) => ({
      id: p.id,
      path: `/blog/${p.slug}`,
      title: p.title,
      status: p.status,
      category: p.category,
      author: p.author.writerProfile?.displayName ?? p.author.name,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      updatedAt: p.updatedAt.toISOString(),
      redirected: isRedirectedPath(`/blog/${p.slug}`),
    })),
    authors: authors.map((a) => ({
      path: `/blog/authors/${a.slug}`,
      name: a.displayName,
      livePosts: a.user._count.blogPostsAuthored,
    })),
    redirects: [
      ...seoRedirects.map((r) => ({ source: r.source, destination: r.destination, statusCode: 308, origin: "built-in" as const, active: true, hits: null })),
      ...runtimeRedirects.map((r) => ({
        source: r.source,
        destination: r.destination,
        statusCode: r.statusCode,
        origin: r.kind === "AUTO_URL_CHANGE" ? ("auto" as const) : ("manual" as const),
        active: r.active,
        hits: r.hits,
      })),
    ],
    routes: routes.map((r) => {
      const served = knownPaths.filter((p) => matchesRoute(p, r.route)).length;
      return { ...r, served, inInventory: r.dynamic ? served > 0 : knownPaths.includes(r.route) };
    }),
  };
}
