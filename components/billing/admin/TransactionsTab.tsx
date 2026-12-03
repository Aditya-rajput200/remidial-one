"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, X } from "lucide-react";
import { useApi, fetchJson, useDebouncedValue } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { CYCLE_TEXT, dateTime, inr, StatusPill } from "@/components/billing/format";
import { Card, Field, inputCls, Td, Th } from "@/components/billing/admin/ui";
import { toast, toastError, confirmToast } from "@/lib/toast";

type Row = {
  id: string;
  status: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  parentName: string | null;
  packageName: string;
  billingCycle: string | null;
  originalMinor: number;
  discountMinor: number;
  finalMinor: number;
  refundedMinor: number;
  method: string | null;
  createdAt: string;
  paidAt: string | null;
  reference: string | null;
  invoice: { id: string; number: string } | null;
};

const STATUSES = ["", "PAID", "CREATED", "PENDING", "AUTHORIZED", "FAILED", "EXPIRED", "CANCELLED", "PARTIALLY_REFUNDED", "REFUNDED"];

export function TransactionsTab({ canRefund }: { canRefund: boolean }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [cycle, setCycle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"date" | "amount">("date");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const dq = useDebouncedValue(q, 300);

  const params = new URLSearchParams();
  if (dq) params.set("q", dq);
  if (status) params.set("status", status);
  if (cycle) params.set("cycle", cycle);
  if (from) params.set("from", new Date(`${from}T00:00:00+05:30`).toISOString());
  if (to) params.set("to", new Date(`${to}T23:59:59+05:30`).toISOString());
  params.set("sort", sort);
  params.set("dir", dir);
  const base = `/api/admin/billing/payments?${params.toString()}`;
  const { data, error, refresh } = useApi<{ rows: Row[]; total: number; page: number; pageSize: number }>(`${base}&page=${page}`, { keepPreviousData: true });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const toggleSort = (k: "date" | "amount") => {
    if (sort === k) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(k);
      setDir("desc");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Field label="Search" className="col-span-2">
            <input className={inputCls} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Student, code, parent, pay_… / order_…" />
          </Field>
          <Field label="Status">
            <select className={inputCls} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace(/_/g, " ").toLowerCase() : "All"}</option>)}
            </select>
          </Field>
          <Field label="Plan type">
            <select className={inputCls} value={cycle} onChange={(e) => { setCycle(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {Object.entries(CYCLE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
          <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
        </div>
        <div className="mt-3 flex justify-end">
          {/* A plain anchor: this is a file download, not a page navigation. */}
          <a
            href={`${base}&format=csv`}
            download
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/15 px-4 text-sm font-medium text-ink hover:border-ink/40"
          >
            <Download className="h-4 w-4" /> Export CSV (Excel)
          </a>
        </div>
      </Card>

      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {!data ? (
        <SkeletonTable rows={6} cols={8} />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr>
                  <Th>Transaction</Th>
                  <Th>Student</Th>
                  <Th>Parent</Th>
                  <Th>Package</Th>
                  <Th right>Original</Th>
                  <Th right>Discount</Th>
                  <Th right><button type="button" onClick={() => toggleSort("amount")}>Final {sort === "amount" ? (dir === "asc" ? "↑" : "↓") : ""}</button></Th>
                  <Th>Method</Th>
                  <Th>Status</Th>
                  <Th><button type="button" onClick={() => toggleSort("date")}>Date {sort === "date" ? (dir === "asc" ? "↑" : "↓") : ""}</button></Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-surface" onClick={() => setOpen(r.id)}>
                    <Td className="font-mono text-xs">{r.id.slice(-10)}</Td>
                    <Td><Link href={`/admin/students/${r.studentId}`} onClick={(e) => e.stopPropagation()} className="text-ink hover:underline">{r.studentName}</Link><div className="text-xs text-muted">{r.studentCode}</div></Td>
                    <Td className="text-muted">{r.parentName ?? "—"}</Td>
                    <Td>{r.packageName}<div className="text-xs text-muted">{r.billingCycle ? CYCLE_TEXT[r.billingCycle] : "Counsellor package"}</div></Td>
                    <Td right>{inr(r.originalMinor)}</Td>
                    <Td right className="text-muted">{r.discountMinor ? `− ${inr(r.discountMinor)}` : "—"}</Td>
                    <Td right className="font-semibold">{inr(r.finalMinor)}</Td>
                    <Td className="text-muted">{r.method ?? "—"}</Td>
                    <Td><StatusPill status={r.status} /></Td>
                    <Td className="whitespace-nowrap text-muted">{dateTime(r.paidAt ?? r.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 ? <p className="py-6 text-center text-sm text-muted-2">No transactions match.</p> : null}
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted">
            <span>{data.total} transaction(s)</span>
            <span className="flex items-center gap-2">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              {page} / {pages}
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </span>
          </div>
        </Card>
      )}
      {open ? <PaymentDrawer id={open} canRefund={canRefund} onClose={() => setOpen(null)} onChanged={refresh} /> : null}
    </div>
  );
}

type Detail = {
  id: string;
  status: string;
  amountMinor: number;
  refundedMinor: number | null;
  method: string | null;
  checkout: string | null;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  failureReason: string | null;
  createdAt: string;
  verifiedAt: string | null;
  payer: { name: string; email: string } | null;
  invoice: { id: string; number: string } | null;
  studentPackage: { name: string; classesPurchased: number; basePriceMinor: number | null; cycleDiscountMinor: number; promoDiscountMinor: number; promoCode: string | null; taxMinor: number } | null;
  events: { fromStatus: string | null; toStatus: string; source: string; note: string | null; createdAt: string }[];
  refunds: { id: string; amountMinor: number; status: string; reason: string | null; creditsReversed: number; initiatedInApp: boolean; createdAt: string }[];
};

function PaymentDrawer({ id, canRefund, onClose, onChanged }: { id: string; canRefund: boolean; onClose: () => void; onChanged: () => void }) {
  const { data, refresh } = useApi<{ payment: Detail }>(`/api/admin/billing/payments/${id}`);
  const [amount, setAmount] = useState("");
  const [credits, setCredits] = useState("0");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const p = data?.payment;

  async function refund() {
    if (!p) return;
    if (!(await confirmToast(`Refund ₹${amount} and take back ${credits} class credit(s)? This sends money back through Razorpay.`, { confirmLabel: "Refund" }))) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/billing/payments/${p.id}/refund`, { method: "POST", body: JSON.stringify({ amount, creditsToReverse: Number(credits), reason }) });
      toast.success("Refund requested");
      setAmount("");
      setReason("");
      await refresh();
      onChanged();
    } catch (error) {
      toastError(error, "Refund failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} aria-label="Payment details">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">Payment</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {!p ? (
          <SkeletonTable rows={4} cols={2} />
        ) : (
          <div className="mt-4 flex flex-col gap-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold">{inr(p.amountMinor)}</span>
              <StatusPill status={p.status} />
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <dt className="text-muted">Package</dt><dd>{p.studentPackage?.name}</dd>
              <dt className="text-muted">Base price</dt><dd>{inr(p.studentPackage?.basePriceMinor ?? p.amountMinor)}</dd>
              <dt className="text-muted">Plan discount</dt><dd>{inr(p.studentPackage?.cycleDiscountMinor ?? 0)}</dd>
              <dt className="text-muted">Promo</dt><dd>{p.studentPackage?.promoCode ? `${p.studentPackage.promoCode} (${inr(p.studentPackage.promoDiscountMinor)})` : "—"}</dd>
              <dt className="text-muted">Tax included</dt><dd>{inr(p.studentPackage?.taxMinor ?? 0)}</dd>
              <dt className="text-muted">Payer</dt><dd>{p.payer ? `${p.payer.name} · ${p.payer.email}` : "—"}</dd>
              <dt className="text-muted">Channel</dt><dd>{p.checkout === "STANDARD_CHECKOUT" ? "Parent checkout" : "Payment link"}{p.method ? ` · ${p.method}` : ""}</dd>
              <dt className="text-muted">Order</dt><dd className="break-all font-mono text-xs">{p.providerOrderId ?? "—"}</dd>
              <dt className="text-muted">Payment</dt><dd className="break-all font-mono text-xs">{p.providerPaymentId ?? "—"}</dd>
              <dt className="text-muted">Created</dt><dd>{dateTime(p.createdAt)}</dd>
              <dt className="text-muted">Verified</dt><dd>{dateTime(p.verifiedAt)}</dd>
              <dt className="text-muted">Refunded</dt><dd>{inr(p.refundedMinor ?? 0)}</dd>
            </dl>
            {p.failureReason ? <p className="rounded-xl bg-error-soft px-3 py-2 text-error">{p.failureReason}</p> : null}
            {p.invoice ? <Link className="font-semibold underline" href={`/payments/receipt/${p.invoice.id}`} target="_blank">Invoice {p.invoice.number}</Link> : null}

            <div>
              <h3 className="font-semibold text-ink">Status history</h3>
              <ol className="mt-1 space-y-1 text-xs text-muted">
                {p.events.length === 0 ? <li>No events recorded (payment predates event history).</li> : null}
                {p.events.map((e, i) => (
                  <li key={i}>{dateTime(e.createdAt)} · {e.fromStatus ?? "—"} → <strong className="text-ink">{e.toStatus}</strong> · {e.source}{e.note ? ` · ${e.note}` : ""}</li>
                ))}
              </ol>
            </div>

            {p.refunds.length ? (
              <div>
                <h3 className="font-semibold text-ink">Refunds</h3>
                <ul className="mt-1 space-y-1 text-xs">
                  {p.refunds.map((r) => (
                    <li key={r.id}>{inr(r.amountMinor)} · <StatusPill status={r.status === "PROCESSED" ? "REFUNDED" : r.status} /> · {r.creditsReversed} credit(s) back{r.initiatedInApp ? "" : " · made outside the app"} · {r.reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {canRefund && (p.status === "PAID" || p.status === "PARTIALLY_REFUNDED") ? (
              <div className="rounded-2xl border border-border p-4">
                <h3 className="font-semibold text-ink">Issue refund</h3>
                <p className="mt-1 text-xs text-muted">Unused class credits being refunded are taken back first. Earnings for delivered classes are not changed.</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Amount (₹)"><input className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" /></Field>
                  <Field label="Credits to take back"><input className={inputCls} value={credits} onChange={(e) => setCredits(e.target.value)} inputMode="numeric" /></Field>
                  <Field label="Reason" className="col-span-2"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                </div>
                <Button className="mt-3" size="sm" variant="primary-black" disabled={busy || !amount || reason.trim().length < 5} onClick={refund}>Refund</Button>
              </div>
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
}
