"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Flame, ImageOff, Loader2, Sparkles, Type } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { cn } from "@/lib/cn";
import type { CoverStatus, DiscoverReadiness, ReadinessPost } from "@/lib/blog/discoverReadiness";

const COVER_LABEL: Record<CoverStatus, string> = {
  ok: "Cover ≥1200px",
  small: "Cover under 1200px",
  missing: "No cover (branded card used)",
  external: "External cover URL (branded card used)",
  unreadable: "Cover couldn't be read",
};

function Tile({ icon: Icon, label, value, tone }: { icon: typeof Flame; label: string; value: string; tone: "good" | "warn" | "bad" | "neutral" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
      <Icon
        className={cn(
          "h-5 w-5 shrink-0",
          tone === "good" && "text-lime-ink",
          tone === "warn" && "text-warning",
          tone === "bad" && "text-error",
          tone === "neutral" && "text-muted",
        )}
        aria-hidden
      />
      <div className="flex min-w-0 flex-col">
        <span className="text-lg font-semibold leading-tight text-ink">{value}</span>
        <span className="text-xs text-muted">{label}</span>
      </div>
    </div>
  );
}

function PostLine({ post, showDate }: { post: ReadinessPost; showDate?: boolean }) {
  const coverBad = post.cover.status !== "ok";
  return (
    <li className="flex flex-col gap-1 border-b border-border py-2.5 last:border-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <Link href={`/admin/blog/${post.id}/edit`} className="font-medium text-ink underline-offset-4 hover:underline">
          {post.title}
        </Link>
        <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          {showDate ? (
            <span className="text-muted">
              {post.updatedAt ? "Updated" : "Published"} {new Date(post.updatedAt ?? post.publishedAt).toLocaleString()}
            </span>
          ) : null}
          {coverBad ? (
            <span className={post.cover.status === "small" || post.cover.status === "missing" ? "text-error" : "text-warning"}>
              {COVER_LABEL[post.cover.status]}
              {post.cover.width ? ` (${post.cover.width}×${post.cover.height})` : ""}
            </span>
          ) : null}
          {post.headline.first ? (
            <span className={post.headline.fails > 0 ? "text-error" : "text-warning"}>{post.headline.first}</span>
          ) : null}
        </div>
      </div>
      <a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-muted hover:text-ink">
        View post ↗
      </a>
    </li>
  );
}

/**
 * Google Discover readiness of published posts (lib/blog/discoverReadiness.ts):
 * cover size, headline guard and the 72-hour freshness window. Discover
 * traffic itself is only fully visible in Search Console.
 */
export function DiscoverReadinessCard() {
  const { data, error, isLoading } = useApi<DiscoverReadiness>("/api/admin/blog/discover");

  return (
    <details className="group rounded-2xl border border-border bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4">
        <Sparkles className="h-4 w-4 text-lime-ink" aria-hidden />
        <span className="text-sm font-semibold text-ink">Google Discover readiness</span>
        {isLoading ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking covers and headlines…
          </span>
        ) : data ? (
          <span className="text-xs text-muted">
            {data.totals.coverOk}/{data.totals.published} covers ready · {data.totals.headlineFails} headline problems ·{" "}
            {data.totals.freshPosts} in the 72-hour window
          </span>
        ) : error ? (
          <span className="text-xs text-error">{error}</span>
        ) : null}
        <span className="ml-auto text-xs font-medium text-muted-2 group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs font-medium text-muted-2 group-open:inline">Hide</span>
      </summary>

      {data ? (
        <div className="flex flex-col gap-5 border-t border-border px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile icon={CheckCircle2} label="Covers ≥1200px wide" value={`${data.totals.coverOk}/${data.totals.published}`} tone={data.totals.coverNeedsWork ? "warn" : "good"} />
            <Tile icon={ImageOff} label="Covers to fix" value={String(data.totals.coverNeedsWork)} tone={data.totals.coverNeedsWork ? "bad" : "good"} />
            <Tile
              icon={Type}
              label="Headlines failing / to review"
              value={`${data.totals.headlineFails} / ${data.totals.headlineWarns}`}
              tone={data.totals.headlineFails ? "bad" : data.totals.headlineWarns ? "warn" : "good"}
            />
            <Tile icon={Flame} label="Published or updated in 72 h" value={String(data.totals.freshPosts)} tone="neutral" />
          </div>

          <section aria-labelledby="discover-needs-work">
            <h3 id="discover-needs-work" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden /> Needs work
            </h3>
            {data.needsWork.length ? (
              <ul className="mt-1">
                {data.needsWork.map((p) => (
                  <PostLine key={p.id} post={p} />
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Every published post has a large cover and a clean headline.</p>
            )}
          </section>

          <section aria-labelledby="discover-fresh">
            <h3 id="discover-fresh" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Flame className="h-4 w-4 text-lime-ink" aria-hidden /> In Discover&apos;s freshness window (72 h)
            </h3>
            {data.fresh.length ? (
              <ul className="mt-1">
                {data.fresh.map((p) => (
                  <PostLine key={p.id} post={p} showDate />
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Nothing published or meaningfully updated in the last 72 hours.</p>
            )}
          </section>

          <p className="text-xs text-muted">
            Discover clicks from the Android Google app show as “google app / discover” in Analytics; the full count (including
            Chrome) is only in{" "}
            <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              Search Console → Performance → Discover
            </a>
            , which appears once the site has enough Discover impressions.
          </p>
        </div>
      ) : null}
    </details>
  );
}
