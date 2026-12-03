"use client";

import { useState, type CSSProperties } from "react";
import { CheckCircle2, CircleAlert, Lock, LockOpen, Play, ShieldCheck } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import { cn } from "@/lib/cn";
import { confirmToast, fetchWithToast, toast } from "@/lib/toast";
import { monthKeyOf, monthRange, shiftMonthKey } from "@/lib/finance/periods";
import type { listPeriods, MonthSnapshot, periodDetail } from "@/lib/finance/closing";
import type { runReconciliation } from "@/lib/finance/reconciliation";
import { Badge, DataTable, Empty, ErrorCard, Field, fmtDate, fmtValue, GhostButton, PageSkeleton, Panel, PrimaryButton, Shimmer, Stat, TextArea } from "@/components/admin/finance/ui";

type Periods = { periods: Awaited<ReturnType<typeof listPeriods>> };
type Detail = Awaited<ReturnType<typeof periodDetail>>;
type Recon = Awaited<ReturnType<typeof runReconciliation>>;
type JobRun = { id: string; job: string; windowKey: string; status: string; attempts: number; startedAt: string; finishedAt: string | null; error: string | null };

const SNAP_LINES: { key: keyof MonthSnapshot["pnl"]; label: string }[] = [
  { key: "netCollectionsMinor", label: "Net collections" },
  { key: "recognisedRevenueMinor", label: "Recognised revenue" },
  { key: "platformRevenueMinor", label: "Platform revenue" },
  { key: "totalExpensesMinor", label: "Operating expenses" },
  { key: "operatingProfitMinor", label: "Operating profit" },
];

function PeriodPanel({ month }: { month: string }) {
  const { can } = usePermissions();
  const { data, error, refresh } = useApi<Detail>(`/api/admin/finance/periods/${month}`, { keepPreviousData: true });
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data || data.month !== month) return <Shimmer className="h-[480px] rounded-2xl" />;
  const closed = data.period?.status === "CLOSED";
  const finished = month < monthKeyOf(new Date());
  const all = data.steps.every((s) => checked[s.key]);
  const snap = (closed ? data.period?.lastSnapshot : null) as MonthSnapshot | null;
  const act = async (body: unknown, success: string) => {
    setBusy(true);
    const res = await fetchWithToast(`/api/admin/finance/periods/${month}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, { error: "Couldn't update the period", success });
    setBusy(false);
    if (res) {
      setChecked({});
      setReason("");
      invalidateApi("/api/admin/finance");
    }
  };
  const close = async () => {
    if (!(await confirmToast(`Close ${data.label}?`, { description: "Expenses, payroll, payouts and budgets dated in this month will be locked. Reopening needs a reason and is audited.", confirmLabel: "Close month" }))) return;
    await act({ action: "close", checklist: checked, note: note || null }, `${data.label} closed and snapshotted`);
  };
  const reopen = async () => {
    if (!(await confirmToast(`Reopen ${data.label}?`, { description: "Edits will be allowed again. The first close snapshot is kept for comparison.", destructive: true, confirmLabel: "Reopen" }))) return;
    await act({ action: "reopen", reason }, `${data.label} reopened`);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Panel
        title={
          <span className="inline-flex items-center gap-2">
            {data.label} {closed ? <Badge tone="info"><Lock className="mr-1 h-3 w-3" aria-hidden />Closed</Badge> : <Badge>OPEN</Badge>}
          </span>
        }
        description={closed ? `Closed ${fmtDate(data.period?.closedAt ?? null)}${(data.period?.closeCount ?? 0) > 1 ? ` · closed ${data.period?.closeCount} times` : ""}` : finished ? "Work through the checklist, then close the month." : "The month is still running — it can be closed once it ends."}
        className="lg:col-span-3"
      >
        <ol className="flex flex-col gap-2">
          {data.steps.map((s, i) => (
            <li key={s.key} className="fin-rise" style={{ "--i": i } as CSSProperties}>
              <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors", checked[s.key] ? "border-lime/40 bg-lime-soft/40" : "border-border hover:bg-surface", closed && "cursor-default")}>
                <input type="checkbox" disabled={closed || !finished} checked={closed || Boolean(checked[s.key])} onChange={(e) => setChecked((c) => ({ ...c, [s.key]: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[var(--color-lime)]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    {s.label}
                    {s.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="No issues found" /> : <CircleAlert className="h-3.5 w-3.5 text-warning" aria-label="Needs review" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {s.detail}
                    {"amountMinor" in s && typeof s.amountMinor === "number" && s.amountMinor ? ` · ${fmtValue(s.amountMinor, "money")}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ol>
        {can("finance.close") && finished ? (
          <div className="mt-4 border-t border-border pt-4">
            {closed ? (
              <div className="flex flex-col gap-3">
                <Field label="Reason for reopening" hint="At least 10 characters. Recorded in the audit log."><TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
                <div><GhostButton disabled={busy || reason.trim().length < 10} onClick={reopen}><LockOpen className="h-4 w-4" aria-hidden /> Reopen month</GhostButton></div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <Field label="Closing note (optional)"><TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
                <div className="flex items-center gap-3">
                  <PrimaryButton busy={busy} disabled={!all} onClick={close}><Lock className="h-4 w-4" aria-hidden /> Close {data.label}</PrimaryButton>
                  {!all ? <span className="text-xs text-muted-2">Tick every step to close.</span> : null}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Panel>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Panel title="Month snapshot" description={snap ? "Figures stored at close, next to today's live figures. A difference means a source record changed after closing." : "Live figures for the month."}>
          <dl className="flex flex-col gap-2 text-sm">
            {SNAP_LINES.map((l) => {
              const live = data.live.pnl[l.key] as number;
              const stored = snap ? (snap.pnl[l.key] as number) : null;
              const diff = stored !== null && stored !== live;
              return (
                <div key={l.key} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">{l.label}</dt>
                  <dd className="text-right tabular-nums">
                    <span className={cn("font-medium", live < 0 ? "text-error" : "text-ink")}>{fmtValue(live, "money")}</span>
                    {stored !== null ? <span className={cn("block text-xs", diff ? "font-medium text-warning" : "text-muted-2")}>{diff ? `closed at ${fmtValue(stored, "money")}` : "matches close"}</span> : null}
                  </dd>
                </div>
              );
            })}
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4">
            <Stat label="Margin on collections" value={fmtValue(data.live.pnl.collectionMarginPct, "pct")} />
            <Stat label="Target" value={fmtValue(data.live.pnl.target.targetPct, "pct")} />
            <Stat label="Unearned balance" value={fmtValue(data.live.balances.deferredMinor, "money")} />
            <Stat label="Teacher payouts pending" value={fmtValue(data.live.balances.teacherPendingMinor, "money")} />
          </div>
        </Panel>
        <Panel title="History">
          {data.history.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {data.history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3">
                  <span>
                    <span className="font-medium text-ink">{h.action === "finance.period.close" ? "Closed" : "Reopened"}</span>
                    <span className="text-muted"> by {h.actor ?? "system"}</span>
                    {(h.metadata as { reason?: string } | null)?.reason ? <span className="block text-xs text-muted-2">“{(h.metadata as { reason: string }).reason}”</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-muted-2">{fmtDate(h.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Never closed.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function ReconciliationPanel({ month }: { month: string }) {
  const r = monthRange(month);
  const [run, setRun] = useState(false);
  const { data, error, isValidating } = useApi<Recon>(run ? `/api/admin/finance/reconciliation?range=custom&from=${r.fromKey}&to=${r.toKey}` : null);
  return (
    <Panel
      title={<span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-lime-deep" aria-hidden /> Reconciliation</span>}
      description="Read-only checks: dashboard totals vs source records, earnings vs classes, payouts vs earnings, refunds vs payments. Nothing is changed."
      action={<GhostButton onClick={() => setRun(true)} disabled={isValidating}><Play className="h-4 w-4" aria-hidden /> {data ? "Re-run" : "Run checks"}</GhostButton>}
    >
      {error ? <ErrorCard error={error} /> : null}
      {!run ? <p className="text-sm text-muted">Run the checks for the selected month.</p> : !data ? <Shimmer className="h-40" /> : (
        <div className="flex flex-col gap-4">
          <DataTable
            dense
            rows={data.checks as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.metric)}
            columns={[
              { key: "metric", label: "Figure" },
              { key: "source", label: "Source records", align: "right", render: (row) => String(row.metric).includes("₹") ? fmtValue(row.source as number, "money", { exact: true }) : String(row.source) },
              { key: "dashboard", label: "Dashboard", align: "right", render: (row) => String(row.metric).includes("₹") ? fmtValue(row.dashboard as number, "money", { exact: true }) : String(row.dashboard) },
              { key: "matches", label: "", align: "right", render: (row) => (row.matches ? <Badge tone="good">Match</Badge> : <Badge tone="bad">Mismatch</Badge>) },
            ]}
          />
          {data.findings.length ? (
            <ul className="flex flex-col gap-2">
              {data.findings.map((f) => (
                <li key={f.check} className={cn("rounded-xl border px-3 py-2.5 text-sm", f.severity === "critical" ? "border-error/25 bg-error-soft/60" : f.severity === "warning" ? "border-warning/25 bg-warning-soft/60" : "border-border bg-surface")}>
                  <p className="font-medium text-ink">{f.title} <span className="font-normal text-muted">· {f.count}{f.amountMinor ? ` · ${fmtValue(f.amountMinor, "money")}` : ""}</span></p>
                  <p className="mt-0.5 text-xs text-muted">{f.detail}</p>
                  {f.sampleIds.length ? <p className="mt-1 break-all font-mono text-[11px] text-muted-2">{f.sampleIds.slice(0, 6).join(", ")}{f.sampleIds.length > 6 ? "…" : ""}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="inline-flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" aria-hidden /> No discrepancies found.</p>
          )}
          {data.ledgerIssues ? <p className="text-xs text-muted-2">Payment-ledger reconciliation: {data.ledgerIssues.open} open issue(s), {data.ledgerIssues.critical} critical (Billing → Reconciliation).</p> : null}
        </div>
      )}
    </Panel>
  );
}

function JobsPanel() {
  const { can } = usePermissions();
  const { data } = useApi<{ runs: JobRun[] }>("/api/admin/finance/jobs");
  const [busy, setBusy] = useState(false);
  const runNow = async () => {
    setBusy(true);
    const res = await fetchWithToast("/api/admin/finance/jobs", { method: "POST" }, { error: "Couldn't run the finance jobs" });
    setBusy(false);
    if (res) {
      const out = (await res.json()) as { results: { status: string }[] };
      toast.success(`${out.results.filter((r) => r.status === "ran").length} job(s) ran, ${out.results.filter((r) => r.status === "skipped").length} already done for this window.`);
      invalidateApi("/api/admin/finance");
    }
  };
  return (
    <Panel
      title="Scheduled jobs"
      description="Daily at 08:00 IST: recurring expenses, month summary and target alert (1st–5th), payroll reminder (from the 25th), weekly payout / unpaid-bill / reconciliation checks. Each window runs once."
      action={can("finance.manage") ? <GhostButton disabled={busy} onClick={runNow}><Play className="h-4 w-4" aria-hidden /> Run now</GhostButton> : null}
    >
      <DataTable
        dense
        rows={(data?.runs ?? []) as unknown as Record<string, unknown>[]}
        rowKey={(r) => String(r.id)}
        columns={[
          { key: "job", label: "Job", render: (r) => String(r.job).replace("finance.", "") },
          { key: "windowKey", label: "Window" },
          { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
          { key: "attempts", label: "Tries", unit: "count" },
          { key: "startedAt", label: "Started", render: (r) => new Date(r.startedAt as string).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }) },
          { key: "error", label: "Error", className: "max-w-[240px] truncate text-error" },
        ]}
        empty={<Empty title="No runs yet">The daily cron (or “Run now”) will record each run here.</Empty>}
      />
    </Panel>
  );
}

export default function FinanceClosingPage() {
  const { get, set } = useUrlState();
  const { data, error, refresh } = useApi<Periods>("/api/admin/finance/periods");
  const month = get("month", shiftMonthKey(monthKeyOf(new Date()), -1));
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  return (
    <div className="flex flex-col gap-4">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Month">
        {data.periods.map((p) => (
          <button
            key={p.month}
            type="button"
            role="tab"
            aria-selected={p.month === month}
            onClick={() => set({ month: p.month })}
            className={cn(
              "flex shrink-0 flex-col items-start rounded-xl border px-3 py-2 text-left transition-[background-color,border-color,transform] active:scale-[0.98]",
              p.month === month ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/30",
            )}
          >
            <span className="text-sm font-medium">{p.label}</span>
            <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px]", p.month === month ? "text-white/70" : "text-muted-2")}>
              {p.status === "CLOSED" ? <Lock className="h-3 w-3" aria-hidden /> : null}
              {p.isCurrent ? "In progress" : p.status === "CLOSED" ? "Closed" : "Open"}
            </span>
          </button>
        ))}
      </div>
      <PeriodPanel month={month} />
      <ReconciliationPanel key={month} month={month} />
      <JobsPanel />
    </div>
  );
}
