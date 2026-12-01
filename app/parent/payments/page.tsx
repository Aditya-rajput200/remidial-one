"use client";

import { Wallet } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { ParentChildPicker, useParentChildren } from "@/components/dashboard/ParentChildPicker";

type Pkg = {
  id: string;
  name: string;
  status: string;
  currency: string;
  priceMinor: number;
  amountPaidMinor: number;
  outstandingMinor: number;
  classesPurchased: number;
  classesScheduled: number;
  classesCompleted: number;
  classesRemaining: number;
  validUntil: string | null;
  paymentDueDate: string | null;
  paymentLinkUrl: string | null;
};

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);

export default function ParentPaymentsPage() {
  const { children, selectedId, choose } = useParentChildren();
  const { data } = useApi<{ packages: Pkg[] }>(selectedId ? `/api/parent/children/${selectedId}` : null);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Payments" description="Packages, classes remaining and anything due. Payments are made on the secure Razorpay page." />
      <ParentChildPicker childList={children} selectedId={selectedId} onChoose={choose} />
      {selectedId && !data ? <SkeletonList rows={2} /> : null}
      {data && data.packages.length === 0 ? (
        <EmptyState icon={Wallet} title="No package yet" description="Your counsellor will share package options with you." />
      ) : null}
      {data?.packages.map((p) => (
        <section key={p.id} className="rounded-2xl border border-border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-ink">{p.name}</h2>
              <p className="text-sm text-muted">
                {p.status === "AWAITING_PAYMENT" ? "Awaiting payment" : p.status.replace(/_/g, " ").toLowerCase()}
                {p.validUntil ? ` · valid until ${new Date(p.validUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}
              </p>
            </div>
            {p.status === "AWAITING_PAYMENT" && p.paymentLinkUrl ? (
              <Button href={p.paymentLinkUrl} target="_blank" rel="noopener noreferrer" size="md" variant="primary-lime">
                Pay {money(p.outstandingMinor, p.currency)}
              </Button>
            ) : null}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fig label="Price" value={money(p.priceMinor, p.currency)} />
            <Fig label="Paid" value={money(p.amountPaidMinor, p.currency)} />
            <Fig label="Classes completed" value={`${p.classesCompleted} / ${p.classesPurchased}`} />
            <Fig label="Classes remaining" value={p.classesRemaining} />
          </div>
          {p.paymentDueDate && p.status === "AWAITING_PAYMENT" ? (
            <p className="mt-3 text-sm text-amber-700">Due by {new Date(p.paymentDueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.</p>
          ) : null}
        </section>
      ))}
    </div>
  );
}

function Fig({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-0.5 text-lg font-semibold text-ink">{value}</div>
    </div>
  );
}
