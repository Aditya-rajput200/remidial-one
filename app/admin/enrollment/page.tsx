"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Copy, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, Segmented, formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { describePricing, quoteDemo, type DemoPricingConfig, type PriorBooking } from "@/lib/demo-bookings/pricing";
import type { ClassGroup, EnrollmentOptions } from "@/lib/enrollment/config";

type Payload = {
  pricing: { config: DemoPricingConfig; saved: boolean; updatedAt: string | null; storageReady: boolean };
  options: { options: EnrollmentOptions; saved: boolean; updatedAt: string | null; storageReady: boolean };
  history: { id: string; action: string; at: string; actor: string; summary: string }[];
  plansByGroup: Record<string, { code: string; name: string; rateMinor: number | null; rateMaxMinor: number | null; feeLabel: string | null }[]>;
  plansReady: boolean;
  enrollUrl: string;
  qrUrl: string;
  payments: { configured: boolean; webhook: boolean; testMode: boolean };
};

const TABS = [
  { key: "pricing", label: "Demo pricing" },
  { key: "options", label: "Enrollment options" },
  { key: "qr", label: "QR code & links" },
  { key: "history", label: "Change history" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const field = "h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink";

async function save(body: unknown): Promise<Payload> {
  const res = await fetch("/api/admin/enrollment-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issue = (json as { issues?: { path: (string | number)[]; message: string }[] }).issues?.[0];
    throw new Error(issue ? `${issue.path.join(" › ")}: ${issue.message}` : (json as { error?: string }).error || "Couldn't save.");
  }
  return json as Payload;
}

export default function EnrollmentSettingsPage() {
  const { data, error, mutate } = useApi<Payload>("/api/admin/enrollment-settings");
  const [tab, setTab] = useState<Tab>("pricing");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Enrollment & demos"
        description="Demo pricing and the choices families see at /enroll. Changes apply to the next family that opens the form — no redeploy — and every save is kept in the change history."
      />
      <Segmented value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t }))} />
      {error ? (
        <p className="rounded-2xl bg-error-soft p-4 text-sm text-error">
          {error.includes("403") || error.toLowerCase().includes("permission") ? "You need the “Change platform settings” permission." : error}
        </p>
      ) : !data ? (
        <SkeletonList rows={4} />
      ) : (
        <>
          {!data.pricing.storageReady ? (
            <p className="rounded-2xl bg-warning-soft p-4 text-sm text-warning">Settings storage isn&apos;t set up yet — deploy the pending migrations first.</p>
          ) : null}
          {tab === "pricing" && <PricingTab data={data} onSaved={mutate} />}
          {tab === "options" && <OptionsTab data={data} onSaved={mutate} />}
          {tab === "qr" && <QrTab data={data} />}
          {tab === "history" && <HistoryTab data={data} />}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function PricingTab({ data, onSaved }: { data: Payload; onSaved: (p: Payload) => void }) {
  const c = data.pricing.config;
  const [active, setActive] = useState(c.active);
  const [initialFee, setInitialFee] = useState(String(c.initialFeeMinor / 100));
  const [included, setIncluded] = useState(String(c.includedDemos));
  const [additionalAllowed, setAdditionalAllowed] = useState(c.additionalAllowed);
  const [fees, setFees] = useState<string[]>(c.additionalFeesMinor.length ? c.additionalFeesMinor.map((f) => String(f / 100)) : ["200"]);
  const [cap, setCap] = useState(c.maxDemosPerLead == null ? "" : String(c.maxDemosPerLead));
  const [busy, setBusy] = useState(false);

  const draft: DemoPricingConfig = useMemo(
    () => ({
      active,
      currency: "INR",
      initialFeeMinor: Math.round(Number(initialFee || 0) * 100),
      includedDemos: Math.max(0, Math.floor(Number(included || 0))),
      additionalAllowed,
      additionalFeesMinor: fees.filter((f) => f !== "").map((f) => Math.round(Number(f) * 100)),
      maxDemosPerLead: cap === "" ? null : Math.floor(Number(cap)),
    }),
    [active, initialFee, included, additionalAllowed, fees, cap],
  );

  // Simulate demos 1..6 for one student with the draft config — the same
  // function the server charges with.
  const simulation = useMemo(() => {
    const priors: PriorBooking[] = [];
    const rows: { n: number; label: string }[] = [];
    for (let n = 1; n <= 6; n++) {
      const q = quoteDemo(draft, priors);
      if (!q.ok) {
        rows.push({ n, label: q.reason });
        break;
      }
      rows.push({ n, label: `${q.feeMinor > 0 ? formatMoney(q.feeMinor) : "No charge"} — ${q.tier.toLowerCase()}` });
      priors.push({ tier: q.tier, status: "COMPLETED", feeMinor: q.feeMinor, paidAt: q.feeMinor > 0 ? new Date() : null, refundedAt: null });
    }
    return rows;
  }, [draft]);

  async function submit() {
    setBusy(true);
    try {
      const next = await save({
        pricing: {
          active,
          currency: "INR",
          initialFee: Number(initialFee || 0),
          includedDemos: Math.floor(Number(included || 0)),
          additionalAllowed,
          additionalFees: fees.filter((f) => f !== "").map(Number),
          maxDemosPerLead: cap === "" ? null : Math.floor(Number(cap)),
        },
      });
      onSaved(next);
      toast.success("Demo pricing saved", { description: describePricing(next.pricing.config) });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <DetailSection title="Demo pricing rule">
          {!data.payments.configured ? (
            <p className="mb-4 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Razorpay keys aren&apos;t set on this server, so paid demos can be booked but not paid online. Free/included demos work.
            </p>
          ) : data.payments.testMode ? (
            <p className="mb-4 rounded-xl bg-warning-soft p-3 text-sm text-warning">Razorpay is in TEST mode — no real money moves.</p>
          ) : null}
          {data.payments.configured && !data.payments.webhook ? (
            <p className="mb-4 rounded-xl bg-warning-soft p-3 text-sm text-warning">RAZORPAY_WEBHOOK_SECRET isn&apos;t set — payments are confirmed only when families return to the site.</p>
          ) : null}

          <label className="flex items-center gap-3 text-sm font-medium text-ink">
            <input type="checkbox" className="h-5 w-5" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Demo booking is open (when off, families can still enroll but not book demos)
          </label>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="initialFee" className="text-xs text-muted">
                Initial demo booking fee (₹)
              </label>
              <input id="initialFee" type="number" min={0} step={1} className={field} value={initialFee} onChange={(e) => setInitialFee(e.target.value)} />
            </div>
            <div>
              <label htmlFor="included" className="text-xs text-muted">
                Demos included in the initial fee (incl. the first)
              </label>
              <input id="included" type="number" min={1} max={10} className={field} value={included} onChange={(e) => setIncluded(e.target.value)} />
            </div>
            <div>
              <label htmlFor="currency" className="text-xs text-muted">
                Currency
              </label>
              <select id="currency" className={field} value="INR" disabled>
                <option value="INR">INR (₹)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cap" className="text-xs text-muted">
                Max demos per student (blank = no limit)
              </label>
              <input id="cap" type="number" min={1} className={field} value={cap} onChange={(e) => setCap(e.target.value)} />
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-surface p-4">
            <label className="flex items-center gap-3 text-sm font-medium text-ink">
              <input type="checkbox" className="h-5 w-5" checked={additionalAllowed} onChange={(e) => setAdditionalAllowed(e.target.checked)} />
              Allow demos beyond the included ones
            </label>
            {additionalAllowed ? (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-muted">Fee for each additional demo, in order. The last fee repeats for every demo after it.</p>
                {fees.map((f, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-36 text-sm text-ink">
                      {i === fees.length - 1 ? `Additional demo ${i + 1}+` : `Additional demo ${i + 1}`}
                    </span>
                    <input
                      type="number"
                      min={0}
                      aria-label={`Fee for additional demo ${i + 1} in rupees`}
                      className={cn(field, "max-w-40")}
                      value={f}
                      onChange={(e) => setFees((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    {fees.length > 1 ? (
                      <button type="button" aria-label="Remove" className="rounded-full p-2 text-muted hover:bg-white" onClick={() => setFees((l) => l.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                  </div>
                ))}
                {fees.length < 10 ? (
                  <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-ink" onClick={() => setFees((l) => [...l, l[l.length - 1] ?? "200"])}>
                    <Plus className="h-4 w-4" aria-hidden /> Add a step
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-xs text-muted">{data.pricing.saved ? `Last saved ${formatDate(data.pricing.updatedAt, true)}` : "Using the built-in defaults — not saved yet."}</p>
            <button type="button" onClick={() => void submit()} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Save pricing
            </button>
          </div>
        </DetailSection>
      </div>
      <DetailSection title="Preview: one student's demos">
        <p className="mb-3 text-sm text-ink">{describePricing(draft)}</p>
        <ol className="space-y-2 text-sm">
          {simulation.map((r) => (
            <li key={r.n} className="flex gap-3 rounded-xl bg-surface px-3 py-2">
              <span className="font-semibold text-ink">#{r.n}</span>
              <span className="text-muted">{r.label}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">
          Cancelled demos give their place back in the allowance; no-shows don&apos;t. A refunded initial fee closes the allowance. Families already part-way through are
          priced on the new rule from their next booking.
        </p>
      </DetailSection>
    </div>
  );
}

// ---------------------------------------------------------------------------

const listText = (l: (string | number)[]) => l.join(", ");
const parseList = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function OptionsTab({ data, onSaved }: { data: Payload; onSaved: (p: Payload) => void }) {
  const o = data.options.options;
  const [groups, setGroups] = useState<ClassGroup[]>(o.classGroups);
  const [boards, setBoards] = useState(listText(o.boards));
  const [subjects, setSubjects] = useState(listText(o.subjects));
  const [perWeek, setPerWeek] = useState(listText(o.classesPerWeek));
  const [days, setDays] = useState(listText(o.days));
  const [performance, setPerformance] = useState(listText(o.performanceLevels));
  const [bands, setBands] = useState(o.timeBands);
  const [offline, setOffline] = useState(o.modes.includes("OFFLINE"));
  const [busy, setBusy] = useState(false);

  const setGroup = (i: number, patch: Partial<ClassGroup>) => setGroups((g) => g.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function submit() {
    setBusy(true);
    try {
      const next = await save({
        options: {
          classGroups: groups,
          boards: parseList(boards),
          subjects: parseList(subjects),
          classesPerWeek: parseList(perWeek).map(Number),
          days: parseList(days),
          timeBands: bands,
          modes: offline ? ["ONLINE", "OFFLINE"] : ["ONLINE"],
          performanceLevels: parseList(performance),
        },
      });
      onSaved(next);
      toast.success("Enrollment options saved");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <DetailSection title="Class groups → plans">
        {!data.plansReady ? (
          <p className="mb-3 rounded-xl bg-warning-soft p-3 text-sm text-warning">The learning-plans table isn&apos;t deployed yet, so families see “counsellor will recommend” until it is.</p>
        ) : null}
        <p className="mb-4 text-sm text-muted">
          A plan is offered for a group when its class-wise fee covers those classes (edit fees in <a className="underline" href="/admin/plans">Learning plans</a>). List plan codes to restrict a group to specific plans.
        </p>
        <div className="space-y-3">
          {groups.map((g, i) => {
            const offered = data.plansByGroup[g.key] ?? [];
            return (
              <div key={i} className="grid gap-2 rounded-xl border border-border p-3 md:grid-cols-[1fr_1fr_70px_70px_1.2fr_auto] md:items-end">
                <div>
                  <label className="text-xs text-muted">Label</label>
                  <input className={field} value={g.label} onChange={(e) => setGroup(i, { label: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs text-muted">Card line</label>
                  <input className={field} value={g.blurb} onChange={(e) => setGroup(i, { blurb: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs text-muted">From</label>
                  <input type="number" min={1} max={12} className={field} value={g.gradeFrom} onChange={(e) => setGroup(i, { gradeFrom: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-xs text-muted">To</label>
                  <input type="number" min={1} max={12} className={field} value={g.gradeTo} onChange={(e) => setGroup(i, { gradeTo: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-xs text-muted">Only these plan codes (optional)</label>
                  <input className={field} placeholder="plan-a, plan-a-plus" value={g.planCodes.join(", ")} onChange={(e) => setGroup(i, { planCodes: parseList(e.target.value) })} />
                </div>
                <button type="button" aria-label="Remove class group" disabled={groups.length <= 1} className="h-11 rounded-full px-3 text-muted hover:bg-surface disabled:opacity-30" onClick={() => setGroups((l) => l.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
                <p className="text-xs text-muted md:col-span-6">
                  key <code>{g.key}</code> · offered now:{" "}
                  {offered.length
                    ? offered.map((p) => `${p.name}${p.rateMinor ? ` (${formatMoney(p.rateMinor)}${p.rateMaxMinor ? `–${formatMoney(p.rateMaxMinor)}` : ""}/h, ${p.feeLabel})` : " (price on counselling)"}`).join(" · ")
                    : "no plan — counsellor recommends"}
                </p>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ink"
          onClick={() => setGroups((l) => [...l, { key: `group-${l.length + 1}`, label: "New group", gradeFrom: 1, gradeTo: 1, blurb: "", planCodes: [] }])}
        >
          <Plus className="h-4 w-4" aria-hidden /> Add a class group
        </button>
      </DetailSection>

      <DetailSection title="Choices">
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["Boards", boards, setBoards, "Comma separated. Keep “Other” to let families type their board."],
              ["Subjects", subjects, setSubjects, "Leave empty to use the published subject catalog."],
              ["Classes per week", perWeek, setPerWeek, "Numbers, comma separated."],
              ["Days", days, setDays, "Shown in this order."],
              ["Current performance levels", performance, setPerformance, ""],
            ] as const
          ).map(([label, value, setter, hint]) => (
            <div key={label}>
              <label className="text-xs text-muted">{label}</label>
              <input className={field} value={value} onChange={(e) => setter(e.target.value)} />
              {hint ? <p className="mt-1 text-xs text-muted-2">{hint}</p> : null}
            </div>
          ))}
          <div>
            <label className="text-xs text-muted">Learning modes</label>
            <label className="flex h-11 items-center gap-3 text-sm text-ink">
              <input type="checkbox" className="h-5 w-5" checked={offline} onChange={(e) => setOffline(e.target.checked)} />
              Also offer offline / home tuition (online is always offered)
            </label>
          </div>
        </div>
        <div className="mt-5">
          <p className="text-xs text-muted">Times of day</p>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {bands.map((b, i) => (
              <div key={b.key} className="rounded-xl border border-border p-3">
                <code className="text-xs text-muted-2">{b.key}</code>
                <input aria-label={`${b.key} label`} className={cn(field, "mt-1")} value={b.label} onChange={(e) => setBands((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input aria-label={`${b.key} hours`} className={cn(field, "mt-2")} value={b.hint} onChange={(e) => setBands((l) => l.map((x, j) => (j === i ? { ...x, hint: e.target.value } : x)))} />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">{data.options.saved ? `Last saved ${formatDate(data.options.updatedAt, true)}` : "Using the built-in defaults — not saved yet."}</p>
          <button type="button" onClick={() => void submit()} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Save options
          </button>
        </div>
      </DetailSection>
    </div>
  );
}

// ---------------------------------------------------------------------------

function QrTab({ data }: { data: Payload }) {
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <DetailSection title="Brochure QR code">
        <div className="flex flex-col items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- authenticated, generated SVG */}
          <img src="/api/admin/enrollment-settings/qr?format=svg" alt="QR code to the enrollment page" className="h-64 w-64 rounded-2xl border border-border bg-white p-2" />
          <div className="flex flex-wrap justify-center gap-2">
            <a href="/api/admin/enrollment-settings/qr?format=svg&download=1" className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white">
              <Download className="h-4 w-4" aria-hidden /> SVG (print)
            </a>
            <a href="/api/admin/enrollment-settings/qr?format=png&download=1" className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink">
              <Download className="h-4 w-4" aria-hidden /> PNG
            </a>
          </div>
          <p className="text-center text-xs text-muted">
            Encodes the permanent page <code>{data.qrUrl}</code>. It never expires; the <code>src=qr</code> tag only marks leads as coming from the brochure.
          </p>
        </div>
      </DetailSection>
      <DetailSection title="Links">
        {[
          ["Website CTA", `${data.enrollUrl}?src=web`],
          ["QR / brochure", data.qrUrl],
          ["Direct", data.enrollUrl],
        ].map(([label, url]) => (
          <div key={label} className="mb-3">
            <p className="text-xs text-muted">{label}</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-surface px-3 py-2 text-sm">{url}</code>
              <button type="button" aria-label={`Copy ${label} link`} className="rounded-full p-2 hover:bg-surface" onClick={() => void copy(url)}>
                <Copy className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        ))}
      </DetailSection>
    </div>
  );
}

function HistoryTab({ data }: { data: Payload }) {
  return (
    <DetailSection title="Pricing & options changes">
      {data.history.length === 0 ? (
        <p className="text-sm text-muted">No changes saved yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.history.map((h) => (
            <li key={h.id} className="flex flex-col gap-0.5 py-3 text-sm sm:flex-row sm:justify-between sm:gap-4">
              <span className="text-ink">{h.summary}</span>
              <span className="shrink-0 text-xs text-muted">
                {h.actor} · {formatDate(h.at, true)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">Full before/after values are in the audit log.</p>
    </DetailSection>
  );
}
