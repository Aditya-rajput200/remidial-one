"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Layers,
  Map as MapIcon,
  Search,
  Shuffle,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export type SeoPageRow = {
  path: string;
  title: string;
  description: string;
  family: string;
  programmatic: boolean;
  sitemap: string;
  primaryKeyword: string | null;
  intent: string;
  priority: string;
  lastModified: string;
  words: number | null;
  sections: string[];
  internalLinks: number | null;
  leadForm: boolean | null;
  enforcement: string;
  indexable: boolean;
  failures: { message: string; blocking: boolean }[];
  pending: string[];
};

export type SeoPagesData = {
  siteUrl: string;
  generatedAt: string;
  pages: SeoPageRow[];
  posts: {
    id: string;
    path: string;
    title: string;
    status: string;
    category: string | null;
    author: string;
    publishedAt: string | null;
    updatedAt: string;
    redirected: boolean;
  }[];
  authors: { path: string; name: string; livePosts: number }[];
  redirects: { source: string; destination: string; statusCode: number; origin: "built-in" | "manual" | "auto"; active: boolean; hits: number | null }[];
  routes: { route: string; dynamic: boolean; area: "public" | "utility" | "signed-in" | "internal"; served: number; inInventory: boolean }[];
};

type Tab = "overview" | "programmatic" | "core" | "blog" | "redirects" | "routes";

const FAMILY_LABEL: Record<string, string> = {
  home: "Home",
  static: "Static page",
  "tuition-core": "Tuition hub",
  "tuition-index": "Tuition index",
  "tuition-subject": "Tuition · subject",
  "tuition-class": "Tuition · class",
  "tuition-board": "Tuition · board",
  "tuition-class-subject": "Tuition · class × subject",
  "tuition-board-class-subject": "Tuition · board × class × subject",
  "tuition-city": "Tuition · city",
  "home-tuition": "Home tuition",
  remedial: "Remedial",
  exam: "Exam",
  "learn-hub": "Learn hub",
  "learn-subject": "Learn · subject",
  "learn-concept": "Learn · concept",
  "learn-chapter": "Learn · chapter",
  skills: "Skills",
  "mentor-profile": "Mentor profile",
  "mentor-acquisition": "Mentor acquisition",
  "job-posting": "Job posting",
  "mentor-guide": "Mentor guide",
  blog: "Blog hub",
  tool: "Tool",
};

const familyLabel = (f: string) => FAMILY_LABEL[f] ?? f;
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export function SeoPagesExplorer({ data }: { data: SeoPagesData }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [query, setQuery] = useState("");

  const programmatic = data.pages.filter((p) => p.programmatic);
  const core = data.pages.filter((p) => !p.programmatic);
  const livePosts = data.posts.filter((p) => p.status === "PUBLISHED" && !p.redirected);
  const publicRoutes = data.routes.filter((r) => r.area === "public");
  const untracked = publicRoutes.filter((r) => !r.inInventory);
  const blocked = data.pages.filter((p) => !p.indexable);
  const withIssues = data.pages.filter((p) => p.failures.length > 0);
  const totalIndexable = data.pages.filter((p) => p.indexable).length + livePosts.length + data.authors.length;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "programmatic", label: "Programmatic pages", count: programmatic.length },
    { id: "core", label: "Core pages", count: core.length },
    { id: "blog", label: "Blog", count: data.posts.length + data.authors.length },
    { id: "redirects", label: "Redirects", count: data.redirects.length },
    { id: "routes", label: "All routes", count: data.routes.length },
  ];

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
          <MapIcon className="h-5 w-5 text-lime-deep" aria-hidden />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold">SEO pages</h1>
            <p className="text-xs text-muted">
              Every page on {data.siteUrl.replace(/^https?:\/\//, "")} — programmatic, core, blog and redirects · generated{" "}
              {new Date(data.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </div>
          <ThemeToggle />
          <Link href="/admin/dashboard" className="text-sm font-medium text-muted hover:text-ink">
            Admin →
          </Link>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6" aria-label="Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                tab === t.id ? "border-lime text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {t.label}
              {t.count !== undefined ? (
                <span className="rounded-full bg-surface-alt px-1.5 py-0.5 text-[11px] font-semibold text-muted">{t.count}</span>
              ) : null}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        {tab !== "overview" ? (
          <label className="relative block max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search path, title, keyword…"
              className="h-10 w-full rounded-full border border-border bg-white pl-9 pr-4 text-sm outline-none focus:border-ink/40"
            />
          </label>
        ) : null}

        {tab === "overview" ? (
          <Overview
            data={data}
            totalIndexable={totalIndexable}
            programmatic={programmatic}
            core={core}
            livePosts={livePosts.length}
            blocked={blocked}
            withIssues={withIssues}
            untracked={untracked}
            goTo={setTab}
          />
        ) : null}
        {tab === "programmatic" ? <PageTable rows={programmatic} query={query} siteUrl={data.siteUrl} groupByFamily /> : null}
        {tab === "core" ? <PageTable rows={core} query={query} siteUrl={data.siteUrl} /> : null}
        {tab === "blog" ? <BlogTable data={data} query={query} /> : null}
        {tab === "redirects" ? <RedirectTable rows={data.redirects} query={query} /> : null}
        {tab === "routes" ? <RouteTable rows={data.routes} query={query} /> : null}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Overview({
  data,
  totalIndexable,
  programmatic,
  core,
  livePosts,
  blocked,
  withIssues,
  untracked,
  goTo,
}: {
  data: SeoPagesData;
  totalIndexable: number;
  programmatic: SeoPageRow[];
  core: SeoPageRow[];
  livePosts: number;
  blocked: SeoPageRow[];
  withIssues: SeoPageRow[];
  untracked: SeoPagesData["routes"];
  goTo: (tab: Tab) => void;
}) {
  const families = useMemo(() => {
    const map = new Map<string, { total: number; indexable: number; programmatic: boolean }>();
    for (const p of data.pages) {
      const e = map.get(p.family) ?? { total: 0, indexable: 0, programmatic: p.programmatic };
      e.total += 1;
      if (p.indexable) e.indexable += 1;
      map.set(p.family, e);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [data.pages]);

  const sitemaps = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.pages) if (p.indexable) map.set(p.sitemap, (map.get(p.sitemap) ?? 0) + 1);
    map.set("blog", livePosts + data.authors.length);
    return [...map.entries()];
  }, [data.pages, data.authors.length, livePosts]);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Indexable URLs" value={totalIndexable} hint="In the XML sitemaps" />
        <Stat label="Programmatic pages" value={programmatic.length} hint={`${new Set(programmatic.map((p) => p.family)).size} families`} onClick={() => goTo("programmatic")} />
        <Stat label="Core pages" value={core.length} onClick={() => goTo("core")} />
        <Stat label="Live blog posts" value={livePosts} hint={`${data.authors.length} author pages`} onClick={() => goTo("blog")} />
        <Stat label="Redirects" value={data.redirects.length} onClick={() => goTo("redirects")} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-white p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
            <Layers className="h-4 w-4" aria-hidden /> Page families
          </h2>
          <div className="mt-3 divide-y divide-border">
            {families.map(([family, e]) => (
              <div key={family} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{familyLabel(family)}</span>
                {e.programmatic ? (
                  <span className="rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-semibold text-ink">programmatic</span>
                ) : null}
                <span className="w-24 text-right tabular-nums text-muted">
                  {e.indexable}/{e.total} indexed
                </span>
                <div className="hidden h-1.5 w-32 overflow-hidden rounded-full bg-surface-alt sm:block">
                  <div className="h-full rounded-full bg-lime" style={{ width: `${(e.indexable / e.total) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-5">
          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Sitemaps</h2>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              <li className="flex justify-between">
                <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="font-medium hover:underline">
                  sitemap.xml (index)
                </a>
              </li>
              {sitemaps.map(([name, count]) => (
                <li key={name} className="flex justify-between">
                  <a href={`/sitemaps/${name}.xml`} target="_blank" rel="noreferrer" className="hover:underline">
                    sitemaps/{name}.xml
                  </a>
                  <span className="tabular-nums text-muted">{count} URLs</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Needs attention</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              <Attention
                ok={blocked.length === 0}
                text={blocked.length ? `${blocked.length} page(s) blocked by the quality gate (noindex)` : "No pages blocked by the quality gate"}
              />
              <Attention
                ok={withIssues.length === 0}
                warn
                text={
                  withIssues.length
                    ? `${withIssues.length} page(s) with quality-gate findings to improve`
                    : "No quality-gate findings"
                }
              />
              <Attention
                ok={untracked.length === 0}
                warn
                text={
                  untracked.length
                    ? `${untracked.length} public route(s) not in the SEO inventory — see All routes`
                    : "Every public route is tracked"
                }
              />
              {data.routes.length === 0 ? <Attention ok={false} warn text="Route scan unavailable in this environment" /> : null}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, onClick }: { label: string; value: number; hint?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="text-xs font-medium text-muted">{label}</span>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      {hint ? <span className="text-xs text-muted-2">{hint}</span> : null}
    </>
  );
  const cls = "flex flex-col gap-0.5 rounded-2xl border border-border bg-white p-4 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "transition-colors hover:border-border-strong")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Attention({ ok, warn, text }: { ok: boolean; warn?: boolean; text: string }) {
  const Icon = ok ? CheckCircle2 : warn ? AlertTriangle : XCircle;
  return (
    <li className="flex items-start gap-2">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", ok ? "text-success" : warn ? "text-warning" : "text-error")} aria-hidden />
      <span>{text}</span>
    </li>
  );
}

// ---------------------------------------------------------------------------

function matches(query: string, ...fields: (string | null | undefined)[]) {
  const q = query.trim().toLowerCase();
  return !q || fields.some((f) => f?.toLowerCase().includes(q));
}

function PageTable({
  rows,
  query,
  siteUrl,
  groupByFamily = false,
}: {
  rows: SeoPageRow[];
  query: string;
  siteUrl: string;
  groupByFamily?: boolean;
}) {
  const [family, setFamily] = useState("all");
  const [status, setStatus] = useState<"all" | "indexable" | "blocked" | "issues">("all");
  const [open, setOpen] = useState<string | null>(null);

  const familyOptions = [...new Set(rows.map((r) => r.family))];
  const filtered = rows.filter(
    (r) =>
      (family === "all" || r.family === family) &&
      (status === "all" ||
        (status === "indexable" && r.indexable) ||
        (status === "blocked" && !r.indexable) ||
        (status === "issues" && r.failures.length > 0)) &&
      matches(query, r.path, r.title, r.primaryKeyword, familyLabel(r.family)),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {groupByFamily ? (
          <select
            value={family}
            onChange={(e) => setFamily(e.target.value)}
            className="h-9 rounded-full border border-border bg-white px-3"
            aria-label="Family"
          >
            <option value="all">All families</option>
            {familyOptions.map((f) => (
              <option key={f} value={f}>
                {familyLabel(f)}
              </option>
            ))}
          </select>
        ) : null}
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="h-9 rounded-full border border-border bg-white px-3"
          aria-label="Status"
        >
          <option value="all">All statuses</option>
          <option value="indexable">Indexable</option>
          <option value="blocked">Blocked (noindex)</option>
          <option value="issues">Has findings</option>
        </select>
        <span className="text-muted">{filtered.length} pages</span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-border bg-surface-alt text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="w-8 px-3 py-2.5" />
              <th className="px-3 py-2.5">Page</th>
              <th className="px-3 py-2.5">Family</th>
              <th className="px-3 py-2.5">Primary keyword</th>
              <th className="px-3 py-2.5">Intent</th>
              <th className="px-3 py-2.5">Prio</th>
              <th className="px-3 py-2.5 text-right">Words</th>
              <th className="px-3 py-2.5">Updated</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((r) => {
              const isOpen = open === r.path;
              return (
                <Fragment key={r.path}>
                  <tr className="cursor-pointer hover:bg-surface" onClick={() => setOpen(isOpen ? null : r.path)}>
                    <td className="px-3 py-2.5 text-muted">
                      {isOpen ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
                    </td>
                    <td className="max-w-[320px] px-3 py-2.5">
                      <p className="truncate font-medium">{r.title}</p>
                      <a
                        href={r.path}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 truncate text-xs text-muted hover:text-ink hover:underline"
                      >
                        {r.path} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                      </a>
                    </td>
                    <td className="px-3 py-2.5 text-muted">{familyLabel(r.family)}</td>
                    <td className="px-3 py-2.5">{r.primaryKeyword ?? <span className="text-muted-2">—</span>}</td>
                    <td className="px-3 py-2.5 capitalize text-muted">{r.intent}</td>
                    <td className="px-3 py-2.5">{r.priority}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.words ?? <span className="text-muted-2">—</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted">{fmtDate(r.lastModified)}</td>
                    <td className="px-3 py-2.5">
                      <StatusPill indexable={r.indexable} findings={r.failures.length} />
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="bg-surface">
                      <td />
                      <td colSpan={8} className="px-3 pb-4 pt-1">
                        <div className="grid gap-4 text-sm md:grid-cols-2">
                          <div className="flex flex-col gap-1.5">
                            <Detail label="Meta description" value={r.description} />
                            <Detail label="Live URL" value={`${siteUrl}${r.path === "/" ? "" : r.path}`} />
                            <Detail label="Sitemap" value={`sitemaps/${r.sitemap}.xml`} />
                            <Detail label="Gate level" value={r.enforcement === "strict" ? "Strict (new family)" : "Legacy (report only)"} />
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <Detail
                              label="Content sections"
                              value={r.sections.length ? r.sections.join(", ") : "—"}
                            />
                            <Detail label="Internal links" value={r.internalLinks?.toString() ?? "—"} />
                            <Detail label="Lead form" value={r.leadForm === null ? "—" : r.leadForm ? "Yes" : "No"} />
                            {r.failures.length ? (
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Quality-gate findings</p>
                                <ul className="mt-1 flex flex-col gap-1">
                                  {r.failures.map((f, i) => (
                                    <li key={i} className="flex items-start gap-1.5">
                                      {f.blocking ? (
                                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
                                      ) : (
                                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                                      )}
                                      {f.message}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}
                            {r.pending.length ? (
                              <Detail label="Waiting on data" value={r.pending.join(" · ")} />
                            ) : null}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {filtered.length === 0 ? <EmptyRow cols={9} /> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="break-words">{value}</p>
    </div>
  );
}

function StatusPill({ indexable, findings }: { indexable: boolean; findings: number }) {
  if (!indexable) {
    return <span className="rounded-full bg-error-soft px-2 py-0.5 text-xs font-semibold text-error">noindex</span>;
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">indexable</span>
      {findings ? (
        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning" title="Quality-gate findings">
          {findings}
        </span>
      ) : null}
    </span>
  );
}

function EmptyRow({ cols }: { cols: number }) {
  return (
    <tr>
      <td colSpan={cols} className="px-3 py-8 text-center text-muted">
        Nothing matches.
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------

const POST_STATUS: Record<string, string> = {
  PUBLISHED: "bg-success-soft text-success",
  DRAFT: "bg-surface-alt text-muted",
  IN_REVIEW: "bg-warning-soft text-warning",
  CHANGES_REQUESTED: "bg-error-soft text-error",
};

function BlogTable({ data, query }: { data: SeoPagesData; query: string }) {
  const [status, setStatus] = useState("all");
  const posts = data.posts.filter(
    (p) => (status === "all" || p.status === status) && matches(query, p.path, p.title, p.author, p.category),
  );
  const authors = data.authors.filter((a) => matches(query, a.path, a.name));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-full border border-border bg-white px-3"
          aria-label="Post status"
        >
          <option value="all">All statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="IN_REVIEW">In review</option>
          <option value="CHANGES_REQUESTED">Changes requested</option>
        </select>
        <span className="text-muted">{posts.length} posts</span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border bg-surface-alt text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-3 py-2.5">Post</th>
              <th className="px-3 py-2.5">Author</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Published</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {posts.map((p) => (
              <tr key={p.id} className="hover:bg-surface">
                <td className="max-w-[360px] px-3 py-2.5">
                  <p className="truncate font-medium">{p.title}</p>
                  {p.status === "PUBLISHED" ? (
                    <a href={p.path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink hover:underline">
                      {p.path} <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  ) : (
                    <span className="text-xs text-muted-2">{p.path} (not live)</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-muted">{p.author}</td>
                <td className="px-3 py-2.5 text-muted">{p.category ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-muted">{fmtDate(p.publishedAt)}</td>
                <td className="px-3 py-2.5">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", POST_STATUS[p.status] ?? "bg-surface-alt text-muted")}>
                    {p.status.replace("_", " ").toLowerCase()}
                  </span>
                  {p.redirected ? (
                    <span className="ml-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">redirected</span>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Link href={`/admin/blog/${p.id}/edit`} className="text-xs font-medium text-muted hover:text-ink">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {posts.length === 0 ? <EmptyRow cols={6} /> : null}
          </tbody>
        </table>
      </div>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
          <FileText className="h-4 w-4" aria-hidden /> Author pages ({authors.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {authors.map((a) => (
            <a
              key={a.path}
              href={a.path}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-border bg-white px-3 py-1.5 text-sm hover:border-border-strong"
            >
              {a.name} <span className="text-muted">· {a.livePosts} live</span>
            </a>
          ))}
          {authors.length === 0 ? <p className="text-sm text-muted">No approved writers yet.</p> : null}
        </div>
      </section>
    </div>
  );
}

function RedirectTable({ rows, query }: { rows: SeoPagesData["redirects"]; query: string }) {
  const filtered = rows.filter((r) => matches(query, r.source, r.destination));
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-white">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="border-b border-border bg-surface-alt text-xs uppercase tracking-wide text-muted">
          <tr>
            <th className="px-3 py-2.5">From</th>
            <th className="w-8 px-3 py-2.5" />
            <th className="px-3 py-2.5">To</th>
            <th className="px-3 py-2.5">Type</th>
            <th className="px-3 py-2.5">Source</th>
            <th className="px-3 py-2.5 text-right">Hits</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {filtered.map((r) => (
            <tr key={`${r.origin}:${r.source}`} className={r.active ? undefined : "opacity-60"}>
              <td className="px-3 py-2.5 font-mono text-xs">{r.source}</td>
              <td className="px-3 py-2.5 text-muted">
                <Shuffle className="h-3.5 w-3.5" aria-hidden />
              </td>
              <td className="px-3 py-2.5 font-mono text-xs">
                <a href={r.destination} target="_blank" rel="noreferrer" className="hover:underline">
                  {r.destination}
                </a>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                {r.statusCode === 302 ? "302 temporary" : `${r.statusCode} permanent`}
                {!r.active ? <span className="ml-1 text-muted-2">(paused)</span> : null}
              </td>
              <td className="px-3 py-2.5 text-xs text-muted">
                {r.origin === "built-in" ? "code" : r.origin === "auto" ? "auto (URL changed)" : "admin"}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums text-xs">{r.hits ?? "—"}</td>
            </tr>
          ))}
          {filtered.length === 0 ? <EmptyRow cols={6} /> : null}
        </tbody>
      </table>
    </div>
  );
}

const AREA_STYLE: Record<string, string> = {
  public: "bg-lime-soft text-ink",
  utility: "bg-surface-alt text-muted",
  "signed-in": "bg-surface-alt text-muted",
  internal: "bg-surface-alt text-muted-2",
};

function RouteTable({ rows, query }: { rows: SeoPagesData["routes"]; query: string }) {
  const [area, setArea] = useState<"all" | "public" | "utility" | "signed-in" | "internal">("public");
  const filtered = rows.filter((r) => (area === "all" || r.area === area) && matches(query, r.route));

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-border bg-white p-6 text-sm text-muted">
        The route scan isn&apos;t available in this environment (app sources weren&apos;t bundled).
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select
          value={area}
          onChange={(e) => setArea(e.target.value as typeof area)}
          className="h-9 rounded-full border border-border bg-white px-3"
          aria-label="Area"
        >
          <option value="public">Public website</option>
          <option value="utility">Utility (login, forms…)</option>
          <option value="signed-in">Signed-in apps</option>
          <option value="internal">Internal</option>
          <option value="all">Everything</option>
        </select>
        <span className="text-muted">{filtered.length} routes</span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-surface-alt text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-3 py-2.5">Route</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Area</th>
              <th className="px-3 py-2.5 text-right">Live URLs</th>
              <th className="px-3 py-2.5">SEO inventory</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((r) => (
              <tr key={r.route} className="hover:bg-surface">
                <td className="px-3 py-2.5 font-mono text-xs">
                  {r.dynamic || r.area !== "public" ? (
                    r.route
                  ) : (
                    <a href={r.route} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                      {r.route} <ArrowRight className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </td>
                <td className="px-3 py-2.5 text-muted">{r.dynamic ? "Template" : "Page"}</td>
                <td className="px-3 py-2.5">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", AREA_STYLE[r.area])}>{r.area}</span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.served || "—"}</td>
                <td className="px-3 py-2.5">
                  {r.area !== "public" ? (
                    <span className="text-xs text-muted-2">not for search</span>
                  ) : r.inInventory ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> tracked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> not tracked
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? <EmptyRow cols={5} /> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
