"use client";

import { useState } from "react";
import { Receipt, Send, XCircle, Plus, ExternalLink } from "lucide-react";
import { useApi, fetchJson, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";

type Balance = {
  id: string;
  name: string;
  kind: string;
  status: string;
  currency: string;
  priceMinor: number;
  amountPaidMinor: number;
  outstandingMinor: number;
  classesPurchased: number;
  classesScheduled: number;
  classesCompleted: number;
  classesNoShow: number;
  classesRemaining: number;
  validFrom: string | null;
  validUntil: string | null;
  paymentDueDate: string | null;
  subjects: { id: string; name: string }[];
  coversAnySubject: boolean;
  isExpired: boolean;
  lastPaymentStatus: string | null;
  paymentLinkUrl: string | null;
};
type CatalogPackage = { id: string; name: string; kind: string; classCount: number | null; priceMinor: number; currency: string; validityDays: number; isActive: boolean };

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-surface text-muted",
  AWAITING_PAYMENT: "bg-amber-50 text-amber-800",
  ACTIVE: "bg-lime-soft text-ink",
  EXHAUSTED: "bg-surface text-muted",
  EXPIRED: "bg-error-soft text-error",
  CANCELLED: "bg-surface text-muted",
};

/**
 * Packages, balances and payments for one student — the admin UI over the
 * Phase-4 backend. Every figure is the server's (lib/payments/balance.ts:
 * derived from Booking and Payment rows), never computed here.
 */
export function StudentPackagesPanel({ studentId }: { studentId: string }) {
  const key = `/api/counsellor/students/${studentId}/packages`;
  const { data, refresh } = useApi<{ packages: Balance[]; gateway: { configured: boolean; testMode: boolean } }>(key);
  const perms = usePermissions();
  const canAssign = perms.can("packages.manage");
  const canRequest = perms.can("payments.request");
  const { data: catalog } = useApi<{ packages: CatalogPackage[] }>(canAssign ? "/api/packages" : null);
  const [assigning, setAssigning] = useState(false);
  const [packageId, setPackageId] = useState("");
  const [requestNow, setRequestNow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      await refresh();
      invalidateApi(`/api/counsellor/students/${studentId}`);
    } catch (error) {
      toastError(error, "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <SkeletonList rows={2} />;

  const totals = data.packages
    .filter((p) => p.status !== "CANCELLED")
    .reduce(
      (t, p) => ({ value: t.value + p.priceMinor, paid: t.paid + p.amountPaidMinor, due: t.due + p.outstandingMinor }),
      { value: 0, paid: 0, due: 0 },
    );
  const currency = data.packages[0]?.currency ?? "INR";

  return (
    <div className="flex flex-col gap-4">
      {!data.gateway.configured ? (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          The payment gateway isn&apos;t configured on this server, so payment links can&apos;t be sent yet. Packages can still be assigned.
        </p>
      ) : data.gateway.testMode ? (
        <p className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800">Payments are in Razorpay test mode — no real money moves.</p>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        <Fig label="Total package value" value={formatMoney(totals.value, currency)} />
        <Fig label="Received" value={formatMoney(totals.paid, currency)} />
        <Fig label="Outstanding" value={formatMoney(totals.due, currency)} tone={totals.due > 0 ? "warn" : undefined} />
      </div>

      {data.packages.length === 0 ? <p className="text-sm text-muted-2">No packages assigned yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {data.packages.map((p) => (
          <li key={p.id} className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{p.name}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[p.status])}>{p.status.replace(/_/g, " ").toLowerCase()}</span>
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {formatMoney(p.priceMinor, p.currency)} · {p.coversAnySubject ? "any subject" : p.subjects.map((s) => s.name).join(", ")}
                  {p.validUntil ? ` · valid until ${formatDate(p.validUntil)}` : ""}
                  {p.paymentDueDate && p.status === "AWAITING_PAYMENT" ? ` · due ${formatDate(p.paymentDueDate)}` : ""}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.paymentLinkUrl && p.status === "AWAITING_PAYMENT" ? (
                  <Button href={p.paymentLinkUrl} target="_blank" rel="noopener noreferrer" size="sm" variant="ghost">
                    <ExternalLink className="h-4 w-4" aria-hidden /> Payment link
                  </Button>
                ) : null}
                {canRequest && (p.status === "DRAFT" || p.status === "AWAITING_PAYMENT") && data.gateway.configured ? (
                  <Button
                    size="sm"
                    variant="secondary-outline"
                    disabled={busy}
                    onClick={() => run(() => fetchJson(`/api/student-packages/${p.id}/payment-request`, { method: "POST" }), "Payment request sent")}
                  >
                    <Send className="h-4 w-4" aria-hidden /> {p.status === "DRAFT" ? "Request payment" : "Resend request"}
                  </Button>
                ) : null}
                {canAssign && p.status !== "CANCELLED" && p.status !== "EXPIRED" ? (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCancelling(cancelling === p.id ? null : p.id)}>
                    <XCircle className="h-4 w-4" aria-hidden /> Cancel
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
              <Mini label="Included" value={p.classesPurchased} />
              <Mini label="Completed" value={p.classesCompleted} />
              <Mini label="Scheduled" value={p.classesScheduled} />
              <Mini label="Missed" value={p.classesNoShow} />
              <Mini label="Remaining" value={p.classesRemaining} strong />
            </div>
            <div className="mt-2 text-xs text-muted">
              Paid {formatMoney(p.amountPaidMinor, p.currency)} · outstanding {formatMoney(p.outstandingMinor, p.currency)}
              {p.lastPaymentStatus ? ` · last payment ${p.lastPaymentStatus.toLowerCase()}` : ""}
            </div>
            {cancelling === p.id ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Input className="flex-1" placeholder="Reason (kept in the audit log)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} aria-label="Cancellation reason" />
                <Button
                  size="sm"
                  variant="primary-black"
                  disabled={busy || !cancelReason.trim()}
                  onClick={() =>
                    run(
                      () => fetchJson(`/api/student-packages/${p.id}`, { method: "PATCH", body: JSON.stringify({ reason: cancelReason.trim() }) }),
                      "Package cancelled",
                    ).then(() => {
                      setCancelling(null);
                      setCancelReason("");
                    })
                  }
                >
                  Cancel package
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {canAssign ? (
        assigning ? (
          <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Package from the catalog
              <select className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink" value={packageId} onChange={(e) => setPackageId(e.target.value)}>
                <option value="">Choose a package</option>
                {catalog?.packages.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {formatMoney(c.priceMinor, c.currency)}
                    {c.classCount ? ` · ${c.classCount} classes` : ""} · {c.validityDays} days
                  </option>
                ))}
              </select>
            </label>
            {catalog && catalog.packages.length === 0 ? (
              <p className="text-xs text-muted">The catalog is empty — add packages under Payments &amp; Packages first.</p>
            ) : null}
            {canRequest && data.gateway.configured ? (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={requestNow} onChange={(e) => setRequestNow(e.target.checked)} />
                Email the payment link to the parent now
              </label>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAssigning(false)}>Cancel</Button>
              <Button
                size="sm"
                variant="primary-black"
                disabled={busy || !packageId}
                onClick={() =>
                  run(
                    () =>
                      fetchJson(`/api/counsellor/students/${studentId}/packages`, {
                        method: "POST",
                        body: JSON.stringify({ packageId, requestPaymentNow: requestNow && canRequest && data.gateway.configured }),
                      }),
                    "Package assigned",
                  ).then(() => {
                    setAssigning(false);
                    setPackageId("");
                  })
                }
              >
                Assign package
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="secondary-outline" className="self-start" onClick={() => setAssigning(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Assign a package
          </Button>
        )
      ) : null}
      <p className="flex items-center gap-1.5 text-xs text-muted-2">
        <Receipt className="h-3.5 w-3.5" aria-hidden /> A package becomes active only when the payment provider confirms payment. Refunds are not issued from here.
      </p>
    </div>
  );
}

function Fig({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="text-xs text-muted-2">{label}</div>
      <div className={cn("mt-0.5 text-lg font-semibold", tone === "warn" ? "text-amber-700" : "text-ink")}>{value}</div>
    </div>
  );
}

function Mini({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-surface p-2">
      <div className={cn("text-base", strong ? "font-semibold text-ink" : "text-ink")}>{value}</div>
      <div className="text-muted-2">{label}</div>
    </div>
  );
}
