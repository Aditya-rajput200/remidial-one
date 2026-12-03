"use client";

import { useState } from "react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { dateTime, StatusPill } from "@/components/billing/format";
import { Card, Td, Th } from "@/components/billing/admin/ui";
import { toast, toastError, confirmToast } from "@/lib/toast";

type Issue = { id: string; check: string; severity: string; message: string; resourceType: string | null; resourceId: string | null; status: string; firstSeenAt: string; lastSeenAt: string; resolutionNote: string | null };
type Data = {
  issues: Issue[];
  runs: { id: string; startedAt: string; finishedAt: string | null; summary: Record<string, number> | null; error: string | null }[];
  jobs: { id: string; job: string; windowKey: string; status: string; attempts: number; startedAt: string; error: string | null }[];
  legacyLots: number;
};

export function ReconciliationTab({ canOpenLegacy }: { canOpenLegacy: boolean }) {
  const [status, setStatus] = useState("OPEN");
  const { data, error, refresh } = useApi<Data>(`/api/admin/billing/reconciliation?status=${status}`);
  const [busy, setBusy] = useState(false);

  async function post(action: "run" | "open-legacy" | "automation") {
    if (action === "open-legacy" && !(await confirmToast(`Open ledgers for ${data?.legacyLots ?? 0} package(s) paid before the credit ledger?`, { description: "Records each package's purchase and its already-completed classes. No teacher earnings are created for past classes.", confirmLabel: "Open ledgers" }))) return;
    setBusy(true);
    try {
      const r = await fetchJson<{ total?: number; opened?: number }>("/api/admin/billing/reconciliation", { method: "POST", body: JSON.stringify({ action }) });
      toast.success(action === "run" ? `Reconciliation found ${r.total ?? 0} issue(s)` : action === "open-legacy" ? `Opened ${r.opened ?? 0} ledger(s)` : "Automation finished");
      await refresh();
    } catch (e) {
      toastError(e, "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function mark(i: Issue, next: "RESOLVED" | "IGNORED" | "OPEN") {
    const note = next === "OPEN" ? "" : window.prompt(`Note for marking this ${next.toLowerCase()} (required):`)?.trim();
    if (next !== "OPEN" && !note) return;
    try {
      await fetchJson("/api/admin/billing/reconciliation", { method: "PATCH", body: JSON.stringify({ id: i.id, status: next, note }) });
      await refresh();
    } catch (e) {
      toastError(e, "Failed");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Compares Razorpay, payments, package activations, class credits, completed classes, teacher earnings and refunds. It never edits a financial record to make totals
        match — it lists the exceptions for a person to decide. Runs daily; issues that disappear are closed automatically.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary-black" disabled={busy} onClick={() => post("run")}>Run reconciliation</Button>
        <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => post("automation")}>Run all billing jobs</Button>
        {canOpenLegacy && (data?.legacyLots ?? 0) > 0 ? (
          <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => post("open-legacy")}>Open legacy ledgers ({data!.legacyLots})</Button>
        ) : null}
      </div>
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}

      <Card
        title="Exceptions"
        actions={
          <select className="h-9 rounded-full border border-border px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter">
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="IGNORED">Ignored</option>
            <option value="ALL">All</option>
          </select>
        }
      >
        {!data ? <SkeletonTable rows={4} cols={5} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr><Th>Severity</Th><Th>Check</Th><Th>Finding</Th><Th>Record</Th><Th>Last seen</Th><Th> </Th></tr></thead>
              <tbody className="divide-y divide-border">
                {data.issues.map((i) => (
                  <tr key={i.id}>
                    <Td><StatusPill status={i.severity} /></Td>
                    <Td className="text-xs font-medium">{i.check.replace(/_/g, " ").toLowerCase()}</Td>
                    <Td>{i.message}{i.resolutionNote ? <div className="text-xs text-muted">Note: {i.resolutionNote}</div> : null}</Td>
                    <Td className="font-mono text-xs text-muted">{`${i.resourceType ?? ""} ${i.resourceId?.slice(-10) ?? ""}`}</Td>
                    <Td className="whitespace-nowrap text-muted">{dateTime(i.lastSeenAt)}</Td>
                    <Td right>
                      {i.status === "OPEN" ? (
                        <span className="flex justify-end gap-2 text-xs">
                          <button type="button" className="underline" onClick={() => mark(i, "RESOLVED")}>Resolve</button>
                          <button type="button" className="underline" onClick={() => mark(i, "IGNORED")}>Ignore</button>
                        </span>
                      ) : (
                        <button type="button" className="text-xs underline" onClick={() => mark(i, "OPEN")}>Reopen</button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.issues.length === 0 ? <p className="py-6 text-center text-sm text-muted-2">Nothing to review.</p> : null}
          </div>
        )}
      </Card>

      {data ? (
        <Card title="Job history">
          <ul className="divide-y divide-border text-sm">
            {data.jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{j.job.replace("billing.", "")} <span className="text-muted">· {j.windowKey}{j.attempts > 1 ? ` · attempt ${j.attempts}` : ""}</span></span>
                <span className="flex items-center gap-2 text-xs text-muted">{dateTime(j.startedAt)} <StatusPill status={j.status} /></span>
                {j.error ? <span className="w-full text-xs text-error">{j.error}</span> : null}
              </li>
            ))}
            {data.jobs.length === 0 ? <li className="py-2 text-muted-2">No jobs have run yet.</li> : null}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
