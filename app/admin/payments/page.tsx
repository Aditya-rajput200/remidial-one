"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Wallet } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { toast, toastError } from "@/lib/toast";

type Summary = {
  totalValueMinor: number;
  receivedMinor: number;
  refundedMinor: number;
  outstandingMinor: number;
  paidCount: number;
  packagesByStatus: Record<string, number>;
  recentPayments: {
    id: string;
    amountMinor: number;
    currency: string;
    status: string;
    createdAt: string;
    studentPackage: { name: string; student: { id: string; user: { name: string } } };
  }[];
  topStudents: { studentId: string; name: string; paidMinor: number }[];
};
type CatalogPackage = {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  classCount: number | null;
  priceMinor: number;
  currency: string;
  validityDays: number;
  isActive: boolean;
  subjects: { id: string; name: string }[];
  _count: { studentPackages: number };
};

export default function PaymentsPage() {
  const perms = usePermissions();
  const canRead = perms.can("payments.read");
  const canManage = perms.can("packages.manage");
  const { data: summary } = useApi<Summary>(canRead ? "/api/admin/payments/summary" : null);
  const { data: catalog, refresh } = useApi<{ packages: CatalogPackage[] }>(canManage ? "/api/packages?includeRetired=true" : null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", classCount: "10", price: "", validityDays: "90", kind: "FIXED_CLASSES" });
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      await fetchJson("/api/packages", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          kind: form.kind,
          classCount: form.kind === "MONTHLY" ? undefined : Number(form.classCount),
          price: Number(form.price),
          validityDays: Number(form.validityDays),
        }),
      });
      toast.success("Package created");
      setCreating(false);
      setForm({ name: "", classCount: "10", price: "", validityDays: "90", kind: "FIXED_CLASSES" });
      await refresh();
    } catch (error) {
      toastError(error, "Could not create the package.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(p: CatalogPackage) {
    try {
      await fetchJson(`/api/packages/${p.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !p.isActive }) });
      toast.success(p.isActive ? "Package retired — existing students keep theirs" : "Package re-activated");
      await refresh();
    } catch (error) {
      toastError(error, "Could not update the package.");
    }
  }

  if (perms.loaded && !canRead && !canManage) {
    return <EmptyState icon={Wallet} title="No access" description="You don't have permission to view payments or packages." />;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Payments & packages" description="Package catalog and revenue, calculated from recorded payments only." />

      {canRead ? (
        !summary ? (
          <SkeletonTable rows={3} cols={4} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Tile label="Total package value" value={formatMoney(summary.totalValueMinor)} />
              <Tile label="Received" value={formatMoney(summary.receivedMinor)} hint={`${summary.paidCount} payments`} />
              <Tile label="Outstanding" value={formatMoney(summary.outstandingMinor)} />
              <Tile label="Refunded" value={formatMoney(summary.refundedMinor)} />
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <DetailSection title="Recent payments">
                {summary.recentPayments.length === 0 ? (
                  <p className="text-sm text-muted-2">No payments recorded yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border text-sm">
                    {summary.recentPayments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="min-w-0">
                          <Link href={`/admin/students/${p.studentPackage.student.id}`} className="font-medium text-ink hover:underline">
                            {p.studentPackage.student.user.name}
                          </Link>
                          <span className="block truncate text-xs text-muted">{p.studentPackage.name} · {formatDate(p.createdAt)}</span>
                        </span>
                        <span className="text-right">
                          <span className="block text-ink">{formatMoney(p.amountMinor, p.currency)}</span>
                          <span className="text-xs text-muted">{p.status.toLowerCase()}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </DetailSection>
              <DetailSection title="Revenue by student">
                {summary.topStudents.length === 0 ? (
                  <p className="text-sm text-muted-2">Nothing received yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border text-sm">
                    {summary.topStudents.map((s) => (
                      <li key={s.studentId} className="flex justify-between py-2">
                        <Link href={`/admin/students/${s.studentId}`} className="text-ink hover:underline">{s.name}</Link>
                        <span className="text-ink">{formatMoney(s.paidMinor)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-muted">
                  Packages: {Object.entries(summary.packagesByStatus).map(([k, v]) => `${v} ${k.replace(/_/g, " ").toLowerCase()}`).join(" · ") || "none"}
                </p>
              </DetailSection>
            </div>
          </>
        )
      ) : null}

      {canManage ? (
        <DetailSection
          title="Package catalog"
          action={
            <Button size="sm" variant="secondary-outline" onClick={() => setCreating((c) => !c)}>
              <Plus className="h-4 w-4" aria-hidden /> New package
            </Button>
          }
        >
          {creating ? (
            <div className="mb-4 grid gap-3 rounded-xl bg-surface p-4 sm:grid-cols-5">
              <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Package name" className="h-10 sm:col-span-2" />
              <select aria-label="Kind" className="h-10 rounded-xl border border-border bg-white px-3 text-sm" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="FIXED_CLASSES">Fixed classes</option>
                <option value="MONTHLY">Monthly</option>
                <option value="CUSTOM">Custom</option>
              </select>
              {form.kind !== "MONTHLY" ? (
                <Input type="number" min={1} placeholder="Classes" value={form.classCount} onChange={(e) => setForm({ ...form, classCount: e.target.value })} aria-label="Classes included" className="h-10" />
              ) : null}
              <Input type="number" min={1} placeholder="Price (₹)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} aria-label="Price in rupees" className="h-10" />
              <Input type="number" min={1} placeholder="Validity (days)" value={form.validityDays} onChange={(e) => setForm({ ...form, validityDays: e.target.value })} aria-label="Validity in days" className="h-10" />
              <div className="flex justify-end sm:col-span-5">
                <Button size="sm" variant="primary-black" disabled={busy || !form.name.trim() || !form.price} onClick={create}>
                  Create package
                </Button>
              </div>
            </div>
          ) : null}
          {!catalog ? (
            <SkeletonTable rows={3} cols={4} />
          ) : catalog.packages.length === 0 ? (
            <p className="text-sm text-muted-2">No packages yet. Prices come only from here — nothing is hardcoded in the app.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                    <th className="px-3 py-2 font-medium">Package</th>
                    <th className="px-3 py-2 font-medium">Classes</th>
                    <th className="px-3 py-2 font-medium">Price</th>
                    <th className="px-3 py-2 font-medium">Validity</th>
                    <th className="px-3 py-2 font-medium">Assigned</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {catalog.packages.map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-2">
                        <span className="font-medium text-ink">{p.name}</span>
                        {!p.isActive ? <span className="ml-2 text-xs text-muted">retired</span> : null}
                        <div className="text-xs text-muted">{p.subjects.length ? p.subjects.map((s) => s.name).join(", ") : "Any subject"}</div>
                      </td>
                      <td className="px-3 py-2">{p.classCount ?? "Monthly"}</td>
                      <td className="px-3 py-2">{formatMoney(p.priceMinor, p.currency)}</td>
                      <td className="px-3 py-2">{p.validityDays} days</td>
                      <td className="px-3 py-2">{p._count.studentPackages}</td>
                      <td className="px-3 py-2 text-right">
                        <Button size="sm" variant="ghost" onClick={() => toggle(p)}>
                          {p.isActive ? "Retire" : "Re-activate"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailSection>
      ) : null}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-1 text-xl font-semibold text-ink">{value}</div>
      {hint ? <div className="text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
