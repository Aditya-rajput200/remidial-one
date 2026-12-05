"use client";

import { useState } from "react";
import { ArrowRight, Pencil, Search, Shuffle, Trash2, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { confirmToast, fetchWithToast } from "@/lib/toast";
import { cn } from "@/lib/cn";

type Redirect = {
  id: string;
  source: string;
  destination: string;
  statusCode: number;
  kind: "MANUAL" | "AUTO_URL_CHANGE";
  note: string | null;
  active: boolean;
  hits: number;
  lastHitAt: string | null;
  createdAt: string;
};

const KEY = "/api/admin/redirects";

type FormState = { id?: string; source: string; destination: string; statusCode: 301 | 302; note: string };
const EMPTY_FORM: FormState = { source: "", destination: "", statusCode: 301, note: "" };

/**
 * Runtime 301/302 redirects (UrlRedirect table, applied by proxy.ts). Edits
 * apply within about a minute, no deploy. Redirects for renamed live posts
 * appear here automatically (marked "auto").
 */
export default function AdminRedirectsPage() {
  const { data, error } = useApi<{ redirects: Redirect[] }>(KEY);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "MANUAL" | "AUTO_URL_CHANGE" | "inactive">("all");

  async function save() {
    if (!form.source.trim() || !form.destination.trim()) return;
    setSaving(true);
    const res = await fetchWithToast(
      form.id ? `${KEY}/${form.id}` : KEY,
      {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: form.source,
          destination: form.destination,
          statusCode: form.statusCode,
          note: form.note,
        }),
      },
      { error: "Could not save the redirect.", success: form.id ? "Redirect updated" : "Redirect added — live within a minute" },
    );
    setSaving(false);
    if (res) {
      setForm(EMPTY_FORM);
      invalidateApi(KEY);
    }
  }

  async function toggle(r: Redirect) {
    const res = await fetchWithToast(
      `${KEY}/${r.id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !r.active }) },
      { error: "Could not update the redirect.", success: r.active ? "Redirect paused" : "Redirect switched on" },
    );
    if (res) invalidateApi(KEY);
  }

  async function remove(r: Redirect) {
    const ok = await confirmToast(`Delete the redirect from ${r.source}?`, {
      description: "Visitors and Google will get a 404 on that URL unless a page exists there.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetchWithToast(`${KEY}/${r.id}`, { method: "DELETE" }, { error: "Could not delete the redirect.", success: "Redirect deleted" });
    if (res) invalidateApi(KEY);
  }

  const q = query.trim().toLowerCase();
  const rows = (data?.redirects ?? []).filter(
    (r) =>
      (filter === "all" || (filter === "inactive" ? !r.active : r.kind === filter)) &&
      (!q || r.source.toLowerCase().includes(q) || r.destination.toLowerCase().includes(q) || r.note?.toLowerCase().includes(q)),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Redirects"
        description="Send an old URL to a new one. 301 = moved for good (keeps Google rankings), 302 = temporary. Changes go live within a minute — no deploy."
      />

      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">{form.id ? "Edit redirect" : "Add a redirect"}</h2>
        <form
          className="mt-3 grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Old URL (from)
            <input
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="/blog/old-post"
              className="h-11 rounded-xl border border-border bg-white px-3 font-mono text-sm text-ink outline-none focus:border-ink/40"
              required
            />
          </label>
          <ArrowRight className="hidden h-5 w-5 self-end justify-self-center text-muted lg:mb-3 lg:block" aria-hidden />
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            New URL (to)
            <input
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              placeholder="/blog/new-post or https://…"
              className="h-11 rounded-xl border border-border bg-white px-3 font-mono text-sm text-ink outline-none focus:border-ink/40"
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Type
            <select
              value={form.statusCode}
              onChange={(e) => setForm({ ...form, statusCode: Number(e.target.value) as 301 | 302 })}
              className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink"
            >
              <option value={301}>301 · Permanent</option>
              <option value={302}>302 · Temporary</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted lg:col-span-3">
            Note (optional)
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Why this redirect exists"
              className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-ink/40"
            />
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm" disabled={saving} className="h-11">
              {form.id ? "Save" : "Add redirect"}
            </Button>
            {form.id ? (
              <Button type="button" size="sm" variant="ghost" className="h-11" onClick={() => setForm(EMPTY_FORM)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
        <p className="mt-3 text-xs text-muted-2">
          When a live blog post&apos;s URL is changed, its old URL gets a 301 here automatically, and any redirect sitting on a
          page that goes live is removed.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search URLs…"
            className="h-9 w-64 rounded-full border border-border bg-white pl-9 pr-3 text-sm outline-none focus:border-ink/40"
          />
        </label>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="h-9 rounded-full border border-border bg-white px-3"
          aria-label="Filter"
        >
          <option value="all">All</option>
          <option value="MANUAL">Added by hand</option>
          <option value="AUTO_URL_CHANGE">Automatic (URL changed)</option>
          <option value="inactive">Paused</option>
        </select>
        {data ? <span className="text-muted">{rows.length} redirects</span> : null}
      </div>

      {error ? (
        <EmptyState
          icon={Shuffle}
          title="Redirects aren't available yet"
          description="The redirects table may not exist yet — apply migration 20261205140000_url_redirects, then reload."
        />
      ) : !data ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Shuffle} title="No redirects" description="Add one above, or rename a live blog post to see an automatic one." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-border bg-surface-alt text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2.5">From</th>
                <th className="px-4 py-2.5">To</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Hits</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} className={cn("hover:bg-surface", !r.active && "opacity-60")}>
                  <td className="max-w-[280px] px-4 py-3">
                    <p className="truncate font-mono text-xs text-ink">{r.source}</p>
                    {r.note ? <p className="mt-0.5 truncate text-xs text-muted-2">{r.note}</p> : null}
                  </td>
                  <td className="max-w-[280px] px-4 py-3">
                    <a href={r.destination} target="_blank" rel="noreferrer" className="block truncate font-mono text-xs text-ink hover:underline">
                      {r.destination}
                    </a>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        r.statusCode === 301 ? "bg-lime-soft text-ink" : "bg-warning-soft text-warning",
                      )}
                    >
                      {r.statusCode} {r.statusCode === 301 ? "permanent" : "temporary"}
                    </span>
                    {r.kind === "AUTO_URL_CHANGE" ? (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-surface-alt px-2 py-0.5 text-xs font-medium text-muted" title="Created automatically when the page's URL changed">
                        <Wand2 className="h-3 w-3" aria-hidden /> auto
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {r.hits}
                    {r.lastHitAt ? (
                      <span className="block text-[11px] text-muted-2">
                        last {new Date(r.lastHitAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggle(r)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
                        r.active ? "bg-success-soft text-success" : "bg-surface-alt text-muted",
                      )}
                      title={r.active ? "Click to pause" : "Click to switch on"}
                    >
                      {r.active ? "Active" : "Paused"}
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      aria-label="Edit"
                      onClick={() =>
                        setForm({
                          id: r.id,
                          source: r.source,
                          destination: r.destination,
                          statusCode: r.statusCode === 302 ? 302 : 301,
                          note: r.note ?? "",
                        })
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete"
                      onClick={() => remove(r)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-error-soft hover:text-error"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
