"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { CYCLE_TEXT, dateTime, inr, shortDate, StatusPill, Tile } from "@/components/billing/format";
import { Card, Field, inputCls, Td, Th } from "@/components/billing/admin/ui";
import { toast, toastError, confirmToast } from "@/lib/toast";

type Pkg = { id: string; name: string; status: string; billingCycle: string | null; classesPurchased: number; classesUsed: number; classesRemaining: number; finalMinor: number; validUntil: string | null; paymentDueDate: string | null };
type Data = {
  student: { id: string; code: string; name: string; grade: string | null };
  wallet: { available: number; purchased: number; consumed: number; expired: number; reserved: number; ledgerTracked: boolean };
  packages: Pkg[];
  outstandingMinor: number;
  payments: { id: string; status: string; amountMinor: number; packageName: string; paidAt: string | null; createdAt: string }[];
  transactions: { id: string; type: string; credits: number; balanceAfter: number; lotBalanceAfter: number; reason: string | null; createdAt: string; packageName: string | null }[];
};

export function StudentWalletTab({ canAdjust }: { canAdjust: boolean }) {
  const [ref, setRef] = useState("");
  const [query, setQuery] = useState<string | null>(null);
  const { data, error, refresh } = useApi<Data>(query ? `/api/admin/billing/wallet/${encodeURIComponent(query)}` : null);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(ref.trim() || null); }}>
          <input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Student ID (e.g. A07) or profile id" aria-label="Student" />
          <Button size="sm" variant="primary-black" type="submit"><Search className="h-4 w-4" /> Open</Button>
        </form>
      </Card>
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {query && !data && !error ? <SkeletonTable rows={4} cols={4} /> : null}
      {data ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">
              <Link href={`/admin/students/${data.student.id}`} className="hover:underline">{data.student.name}</Link>{" "}
              <span className="text-sm font-normal text-muted">{data.student.code}{data.student.grade ? ` · ${data.student.grade}` : ""}</span>
            </h2>
          </div>
          {!data.wallet.ledgerTracked && data.packages.some((p) => p.status === "ACTIVE") ? (
            <p className="rounded-xl bg-warning-soft px-4 py-2 text-sm text-warning">This student&apos;s package predates the credit ledger. It opens automatically on the next completed class, or use Reconciliation → Open legacy ledgers.</p>
          ) : null}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Tile label="Available credits" value={data.wallet.available} tone="lime" />
            <Tile label="Purchased" value={data.wallet.purchased} />
            <Tile label="Used" value={data.wallet.consumed} />
            <Tile label="Expired" value={data.wallet.expired} />
            <Tile label="Outstanding" value={inr(data.outstandingMinor)} />
          </div>

          <Card title="Packages">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr><Th>Package</Th><Th>Status</Th><Th right>Credits left</Th><Th right>Paid</Th><Th>Valid until</Th><Th> </Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {data.packages.map((p) => (
                    <LotRow key={p.id} p={p} studentId={data.student.id} canAdjust={canAdjust} onChanged={refresh} />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Credit ledger">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr><Th>When</Th><Th>Type</Th><Th right>Change</Th><Th right>Balance</Th><Th>Package</Th><Th>Reason</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {data.transactions.map((t) => (
                    <tr key={t.id}>
                      <Td className="whitespace-nowrap text-muted">{dateTime(t.createdAt)}</Td>
                      <Td className="text-xs font-medium">{t.type.replace(/_/g, " ").toLowerCase()}</Td>
                      <Td right className={t.credits > 0 ? "text-success" : "text-error"}>{t.credits > 0 ? `+${t.credits}` : t.credits}</Td>
                      <Td right>{t.balanceAfter}</Td>
                      <Td className="text-muted">{t.packageName ?? "—"}</Td>
                      <Td className="text-muted">{t.reason ?? "—"}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.transactions.length === 0 ? <p className="py-4 text-center text-sm text-muted-2">No ledger entries yet.</p> : null}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function LotRow({ p, studentId, canAdjust, onChanged }: { p: Pkg; studentId: string; canAdjust: boolean; onChanged: () => void }) {
  const [mode, setMode] = useState<"adjust" | "extend" | null>(null);
  const [credits, setCredits] = useState("1");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const paid = ["ACTIVE", "EXHAUSTED", "EXPIRED"].includes(p.status);

  async function submit() {
    const msg = mode === "adjust" ? `${Number(credits) > 0 ? "Add" : "Remove"} ${Math.abs(Number(credits))} credit(s) on "${p.name}"?` : `Extend "${p.name}" to ${date}?`;
    if (!(await confirmToast(msg, { description: "This is recorded in the ledger and audit log with your name and reason.", confirmLabel: "Confirm" }))) return;
    setBusy(true);
    try {
      if (mode === "adjust") {
        await fetchJson("/api/admin/billing/wallet/adjust", { method: "POST", body: JSON.stringify({ studentId, lotId: p.id, credits: Number(credits), reason, requestId: crypto.randomUUID() }) });
      } else {
        await fetchJson(`/api/admin/billing/packages/${p.id}/extend`, { method: "POST", body: JSON.stringify({ newValidUntil: `${date}T23:59:59+05:30`, reason }) });
      }
      toast.success("Recorded");
      setMode(null);
      setReason("");
      onChanged();
    } catch (error) {
      toastError(error, "Could not apply");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <tr>
        <Td><div className="font-medium text-ink">{p.name}</div><div className="text-xs text-muted">{p.billingCycle ? CYCLE_TEXT[p.billingCycle] : "Counsellor package"} · {p.classesPurchased} classes</div></Td>
        <Td><StatusPill status={p.status} /></Td>
        <Td right className="font-semibold">{p.classesRemaining}</Td>
        <Td right>{inr(p.finalMinor)}</Td>
        <Td>{shortDate(p.validUntil ?? p.paymentDueDate)}</Td>
        <Td right>
          {canAdjust && paid ? (
            <span className="flex justify-end gap-3 text-xs font-medium">
              <button type="button" className="underline" onClick={() => setMode(mode === "adjust" ? null : "adjust")}>Adjust credits</button>
              <button type="button" className="underline" onClick={() => setMode(mode === "extend" ? null : "extend")}>Extend</button>
            </span>
          ) : null}
        </Td>
      </tr>
      {mode ? (
        <tr>
          <td colSpan={6} className="bg-surface p-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              {mode === "adjust" ? (
                <Field label="Credits (+ add / − remove)"><input className={inputCls} value={credits} onChange={(e) => setCredits(e.target.value)} inputMode="numeric" /></Field>
              ) : (
                <Field label="New expiry date"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              )}
              <Field label="Reason (required)" className="md:col-span-2"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <div className="flex items-end">
                <Button size="sm" variant="primary-black" disabled={busy || reason.trim().length < 5 || (mode === "adjust" ? !Number(credits) : !date)} onClick={submit}>Apply</Button>
              </div>
            </div>
            {mode === "adjust" && Number(credits) > 0 ? <p className="mt-2 text-xs text-muted">Extra credits carry no revenue, so the teacher earns ₹0 for those classes unless an earning adjustment is made.</p> : null}
          </td>
        </tr>
      ) : null}
    </>
  );
}
