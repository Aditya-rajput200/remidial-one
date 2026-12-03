"use client";

import { Wallet } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { CreditBar, CYCLE_TEXT, shortDate, StatusPill } from "@/components/billing/format";

type Overview = {
  student: { name: string; teachers: { subject: string; teacher: string }[] };
  wallet: { available: number; reserved: number; ledgerTracked: boolean };
  current: {
    name: string;
    status: string;
    billingCycle: string | null;
    classesPurchased: number;
    classesUsed: number;
    classesRemaining: number;
    validUntil: string | null;
  } | null;
  nextDue: { date: string; kind: "REQUESTED" | "RENEWAL" } | null;
  payments: { id: string; status: string; packageName: string; paidAt: string | null; createdAt: string }[];
};

/**
 * The student's own view: classes left, package expiry, renewal date.
 * Read-only by design — students can't buy, pay or change anything here;
 * payments are made by a parent from the parent dashboard.
 */
export default function StudentFeesPage() {
  const { data, error } = useApi<Overview>("/api/billing/students/me");
  const c = data?.current ?? null;
  const left = data ? (data.wallet.ledgerTracked ? data.wallet.available : c?.classesRemaining ?? 0) : 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="My classes & package" description="How many classes you have left and when your package renews." />
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {!data && !error ? <SkeletonList rows={2} /> : null}
      {data ? (
        <>
          <section className="rounded-3xl bg-ink p-6 text-white">
            <div className="flex items-end gap-2">
              <span className="text-5xl font-bold leading-none text-lime-ink">{left}</span>
              <span className="pb-1 text-white/70">classes left</span>
            </div>
            {data.wallet.reserved > 0 ? <p className="mt-1 text-xs text-white/60">{data.wallet.reserved} already on your timetable</p> : null}
            {c ? <CreditBar className="mt-4 [&_*]:text-white/70" total={c.classesPurchased} used={c.classesUsed} /> : null}
            {left <= 2 ? (
              <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm">
                {left === 0 ? "Your classes are used up." : `Only ${left} class${left === 1 ? "" : "es"} left.`} Ask your parent to renew so classes continue.
              </p>
            ) : null}
          </section>

          {c ? (
            <section className="rounded-2xl border border-border bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-ink">{c.name}</h2>
                  <p className="text-sm text-muted">{c.billingCycle ? CYCLE_TEXT[c.billingCycle] : "Package"} · valid until {shortDate(c.validUntil)}</p>
                </div>
                <StatusPill status={c.status} />
              </div>
              {data.nextDue ? (
                <p className="mt-3 text-sm text-muted">
                  {data.nextDue.kind === "RENEWAL" ? "Renewal due" : "Payment due"} {shortDate(data.nextDue.date)}
                </p>
              ) : null}
              {data.student.teachers.length ? (
                <ul className="mt-3 text-sm text-muted">
                  {data.student.teachers.map((t) => (
                    <li key={t.subject}>
                      {t.subject}: <span className="text-ink">{t.teacher}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : (
            <EmptyState icon={Wallet} title="No active package" description="Your parent or counsellor will set one up." />
          )}

          {data.payments.length ? (
            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="font-semibold text-ink">Payment status</h2>
              <ul className="mt-2 divide-y divide-border text-sm">
                {data.payments.slice(0, 10).map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2">
                    <span>
                      {p.packageName} <span className="text-muted">· {shortDate(p.paidAt ?? p.createdAt)}</span>
                    </span>
                    <StatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
