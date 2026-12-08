"use client";

import { useState } from "react";
import { Copy, Eye, EyeOff, Mail, MessageSquareQuote, Star, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { confirmToast, fetchWithToast, toast } from "@/lib/toast";
import { STAGE_LABEL, type ReviewSettings } from "@/lib/reviews/shared";
import { cn } from "@/lib/cn";

type Review = {
  id: string;
  link: string;
  stage: "AFTER_DEMO" | "FIRST_MONTH" | "MANUAL";
  parentName: string;
  studentName: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  rating: number | null;
  comment: string | null;
  displayName: string | null;
  consentToPublish: boolean;
  submittedAt: string | null;
  emailSentAt: string | null;
  googleClickedAt: string | null;
  published: boolean;
  createdAt: string;
};

type Payload = { settings: ReviewSettings; storageReady: boolean; reviews: Review[] };

const KEY = "/api/admin/reviews";
const INPUT = "h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-ink/40";

function waLink(r: { phone: string | null; parentName: string; studentName: string; link: string }) {
  const digits = (r.phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hi ${r.parentName.split(/\s+/)[0]}, this is Remedial One. How are ${r.studentName}'s classes going? We'd value your honest feedback, it takes about two minutes: ${r.link}`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

function fmt(d: string | null) {
  return d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—";
}

/**
 * Parent reviews: private feedback links for families, consented testimonials
 * for the website, and the hand-off to Google reviews. Every parent who
 * submits is shown the Google link, whatever their rating (no review gating).
 */
export default function AdminReviewsPage() {
  const { data, error } = useApi<Payload>(KEY);
  const [draft, setSettings] = useState<ReviewSettings | null>(null);
  const [form, setForm] = useState({ parentName: "", studentName: "", email: "", phone: "", city: "", sendEmail: true });
  const [filter, setFilter] = useState<"all" | "pending" | "submitted" | "publishable" | "published">("all");
  const [busy, setBusy] = useState(false);

  const settings = draft ?? data?.settings ?? null;

  async function saveSettings() {
    if (!settings) return;
    setBusy(true);
    const res = await fetchWithToast(
      `${KEY}/settings`,
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) },
      { error: "Could not save the settings.", success: "Review settings saved" },
    );
    setBusy(false);
    if (res) invalidateApi(KEY);
  }

  async function create() {
    if (!form.parentName.trim() || !form.studentName.trim()) return;
    setBusy(true);
    const res = await fetchWithToast(
      KEY,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) },
      { error: "Could not create the review link." },
    );
    setBusy(false);
    if (!res) return;
    const out = (await res.json()) as { link: string; emailed: { ok: boolean } | null };
    await navigator.clipboard?.writeText(out.link).catch(() => null);
    toast.success(out.emailed?.ok ? "Link created and emailed (also copied)" : "Link created and copied — send it on WhatsApp");
    setForm({ parentName: "", studentName: "", email: "", phone: "", city: "", sendEmail: true });
    invalidateApi(KEY);
  }

  async function act(r: Review, action: "publish" | "unpublish" | "resend") {
    const msg = { publish: "Published on the website", unpublish: "Taken off the website", resend: "Review link emailed" }[action];
    const res = await fetchWithToast(
      `${KEY}/${r.id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) },
      { error: "Could not update the review.", success: msg },
    );
    if (res) invalidateApi(KEY);
  }

  async function remove(r: Review) {
    const ok = await confirmToast(`Delete the review from ${r.parentName}?`, {
      description: "The family's link stops working and the review is removed for good.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetchWithToast(`${KEY}/${r.id}`, { method: "DELETE" }, { error: "Could not delete the review.", success: "Review deleted" });
    if (res) invalidateApi(KEY);
  }

  const reviews = data?.reviews ?? [];
  const submitted = reviews.filter((r) => r.submittedAt);
  const rows = reviews.filter((r) =>
    filter === "all"
      ? true
      : filter === "pending"
        ? !r.submittedAt
        : filter === "submitted"
          ? Boolean(r.submittedAt)
          : filter === "publishable"
            ? r.consentToPublish && !r.published && Boolean(r.comment)
            : r.published,
  );
  const avg = submitted.length ? submitted.reduce((s, r) => s + (r.rating ?? 0), 0) / submitted.length : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Parent reviews"
        description="Ask families for honest feedback, publish the ones they allow on the website, and point every parent to your Google profile."
      />

      {data && !data.storageReady ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-ink">
          The reviews table isn&apos;t in the database yet. Apply migration <code className="font-mono">20261208160000_parent_reviews</code>, then reload.
        </div>
      ) : null}

      {/* Stats */}
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Links sent", value: String(reviews.length) },
          { label: "Responses", value: String(submitted.length) },
          { label: "Average rating (internal)", value: submitted.length ? avg.toFixed(1) : "—" },
          { label: "Opened Google review", value: String(reviews.filter((r) => r.googleClickedAt).length) },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-white p-4">
            <p className="text-xs text-muted">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold text-ink">{data ? s.value : "…"}</p>
          </div>
        ))}
      </div>

      {/* Settings */}
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Settings</h2>
        {settings ? (
          <div className="mt-3 grid gap-4">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Google review link (Google Business Profile → Ask for reviews → copy link)
              <input
                value={settings.googleReviewUrl ?? ""}
                onChange={(e) => setSettings({ ...settings, googleReviewUrl: e.target.value || null })}
                placeholder="https://g.page/r/…/review"
                className={cn(INPUT, "font-mono")}
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1 accent-ink" checked={settings.autoAfterDemo} onChange={(e) => setSettings({ ...settings, autoAfterDemo: e.target.checked })} />
              <span>
                Email a review link after each completed demo class <span className="text-muted">(2 hours to 7 days after it is marked completed; families with an email only)</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1 accent-ink" checked={settings.autoFirstMonth} onChange={(e) => setSettings({ ...settings, autoFirstMonth: e.target.checked })} />
              <span>
                Email the linked parent a review link after the student&apos;s first month <span className="text-muted">(30 days after the first completed class)</span>
              </span>
            </label>
            <div>
              <Button size="sm" variant="primary-black" onClick={() => void saveSettings()} disabled={busy}>
                Save settings
              </Button>
            </div>
          </div>
        ) : (
          <Skeleton className="mt-3 h-24" />
        )}
      </section>

      {/* Manual link */}
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Create a review link</h2>
        <p className="mt-1 text-xs text-muted">For a family you want to ask now, for example on WhatsApp. The link is copied for you.</p>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input className={INPUT} placeholder="Parent name *" value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} required />
          <input className={INPUT} placeholder="Student name *" value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} required />
          <input className={INPUT} placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <input className={INPUT} placeholder="Parent email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className={INPUT} placeholder="WhatsApp number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="accent-ink" checked={form.sendEmail} onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })} />
            Email it now (if an email is given)
          </label>
          <div>
            <Button type="submit" size="sm" variant="primary-black" disabled={busy}>
              Create link
            </Button>
          </div>
        </form>
      </section>

      {/* List */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["pending", "Waiting for reply"],
              ["submitted", "Replied"],
              ["publishable", "Ready to publish"],
              ["published", "On website"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", filter === k ? "border-ink bg-ink text-white" : "border-border bg-white text-ink")}
            >
              {label}
            </button>
          ))}
        </div>

        {error ? <p className="text-sm text-error">Could not load reviews.</p> : null}
        {!data ? (
          <Skeleton className="h-40" />
        ) : rows.length === 0 ? (
          <EmptyState icon={MessageSquareQuote} title="No reviews here yet" description="Create a link above, or switch on the automatic emails in Settings." />
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {r.parentName} <span className="font-normal text-muted">· {r.studentName}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {STAGE_LABEL[r.stage]} · created {fmt(r.createdAt)} · emailed {fmt(r.emailSentAt)} · replied {fmt(r.submittedAt)}
                      {r.googleClickedAt ? " · opened Google" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {r.published ? <span className="rounded-full bg-lime/30 px-2.5 py-1 text-xs font-medium text-ink">On website</span> : null}
                    {r.submittedAt && !r.consentToPublish ? <span className="rounded-full bg-surface px-2.5 py-1 text-xs text-muted">Private</span> : null}
                  </div>
                </div>

                {r.submittedAt ? (
                  <div className="mt-3 rounded-xl bg-surface p-3">
                    <div className="flex items-center gap-0.5" aria-label={`${r.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className={cn("h-4 w-4", n <= (r.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-border-strong")} aria-hidden />
                      ))}
                    </div>
                    {r.comment ? <p className="mt-2 whitespace-pre-line text-sm text-ink">{r.comment}</p> : <p className="mt-2 text-sm text-muted">No comment.</p>}
                    {r.consentToPublish ? <p className="mt-2 text-xs text-muted">Shown as: {r.displayName || r.parentName}{r.city ? `, ${r.city}` : ""}</p> : null}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary-outline"
                    onClick={() => {
                      void navigator.clipboard?.writeText(r.link).then(() => toast.success("Link copied"));
                    }}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Copy link
                  </Button>
                  {r.phone ? (
                    <Button size="sm" variant="secondary-outline" href={waLink(r)} target="_blank" rel="noopener noreferrer">
                      WhatsApp
                    </Button>
                  ) : null}
                  {r.email && !r.submittedAt ? (
                    <Button size="sm" variant="secondary-outline" onClick={() => void act(r, "resend")}>
                      <Mail className="mr-1.5 h-3.5 w-3.5" aria-hidden /> {r.emailSentAt ? "Email again" : "Email link"}
                    </Button>
                  ) : null}
                  {r.published ? (
                    <Button size="sm" variant="secondary-outline" onClick={() => void act(r, "unpublish")}>
                      <EyeOff className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Remove from website
                    </Button>
                  ) : r.consentToPublish && r.comment ? (
                    <Button size="sm" variant="primary-black" onClick={() => void act(r, "publish")}>
                      <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Publish on website
                    </Button>
                  ) : null}
                  <Button size="sm" variant="secondary-outline" onClick={() => void remove(r)}>
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
