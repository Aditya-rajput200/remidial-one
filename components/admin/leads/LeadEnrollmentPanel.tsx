"use client";

import Link from "next/link";
import { useState } from "react";
import { Copy, CreditCard, Loader2 } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { DetailSection, Facts, formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { BookingStatusPill } from "@/components/admin/demo-bookings/DemoBookingDrawer";
import { DEMO_TIER_LABEL, type DemoBookingStatusKey, type DemoTier } from "@/lib/demo-bookings/pricing";

type Data = {
  enrollment: {
    classGroup: string | null;
    selectedPlan: { name?: string; rateMinor?: number | null; rateMaxMinor?: number | null; currency?: string; classGroupLabel?: string } | null;
    classesPerWeek: number | null;
    preferredDays: string[];
    preferredTimeBands: string[];
    academicPerformance: string | null;
    learningChallenges: string | null;
    studentDob: string | null;
    state: string | null;
    enrollmentSubmittedAt: string | null;
    convertedStudent: { studentCode: string } | null;
  };
  bookings: {
    id: string;
    number: string;
    tier: DemoTier;
    status: DemoBookingStatusKey;
    feeMinor: number;
    currency: string;
    paidAt: string | null;
    refundedAt: string | null;
    createdAt: string;
    payments: { status: string }[];
  }[];
  usage: { used: number; initialPaid: boolean; includedRemaining: number };
  paidTotalMinor: number;
  nextQuote: { ok: true; feeMinor: number; currency: string; explanation: string } | { ok: false; reason: string };
};

/**
 * The lead page's view of the public enrollment form and the lead's paid
 * demo bookings: what was paid, how many demos are used, how many included
 * ones remain, and what the next one would cost under the current pricing.
 */
export function LeadEnrollmentPanel({ leadId, canManage, onChanged }: { leadId: string; canManage: boolean; onChanged: () => void }) {
  const { data, refresh } = useApi<Data>(`/api/admin/leads/${leadId}/demo-bookings`);
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<{ payUrl: string | null; statusUrl: string; paymentError: string | null } | null>(null);

  if (!data) return null;
  const e = data.enrollment;
  const plan = e.selectedPlan;

  async function create() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/demo-bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId }) });
      const json = (await res.json().catch(() => ({}))) as { payUrl?: string | null; statusUrl?: string; paymentError?: string | null; feeMinor?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Couldn't create the booking.");
      setLinks({ payUrl: json.payUrl ?? null, statusUrl: json.statusUrl ?? "", paymentError: json.paymentError ?? null });
      toast.success(json.feeMinor ? "Booking created — share the payment link with the family" : "Booking created — no charge, ready to schedule");
      invalidateApi("/api/admin/demo-bookings");
      await refresh();
      onChanged();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy — select the link instead.");
    }
  };

  const hasEnrollment = Boolean(e.enrollmentSubmittedAt);
  if (!hasEnrollment && data.bookings.length === 0 && !canManage) return null;

  return (
    <DetailSection
      title="Enrollment & paid demos"
      action={
        canManage && data.nextQuote.ok && !data.bookings.some((b) => b.status === "PAYMENT_PENDING") ? (
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-ink/15 px-3 text-sm font-semibold text-ink hover:border-ink/40 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
            New paid demo booking ({data.nextQuote.feeMinor > 0 ? formatMoney(data.nextQuote.feeMinor, data.nextQuote.currency) : "no charge"})
          </button>
        ) : null
      }
    >
      {hasEnrollment ? (
        <Facts
          items={[
            { label: "Enrollment form", value: `Submitted ${formatDate(e.enrollmentSubmittedAt, true)}` },
            { label: "Student ID", value: e.convertedStudent?.studentCode ?? "Assigned on conversion" },
            {
              label: "Selected plan",
              value: plan?.name
                ? `${plan.name}${plan.classGroupLabel ? ` · ${plan.classGroupLabel}` : ""}${plan.rateMinor ? ` · ${formatMoney(plan.rateMinor, plan.currency)}${plan.rateMaxMinor ? `–${formatMoney(plan.rateMaxMinor, plan.currency)}` : ""}/h` : ""}`
                : "Counsellor to recommend",
            },
            { label: "Weekly", value: e.classesPerWeek ? `${e.classesPerWeek}/week · ${e.preferredDays.join(", ")} · ${e.preferredTimeBands.map((b) => b.toLowerCase()).join(", ")}` : "—" },
            { label: "Performance", value: e.academicPerformance ?? "—" },
            { label: "Date of birth", value: e.studentDob ? formatDate(e.studentDob) : "—" },
            { label: "Learning challenges", value: e.learningChallenges ?? "—" },
            { label: "State", value: e.state ?? "—" },
          ]}
        />
      ) : (
        <p className="text-sm text-muted">This lead didn&apos;t come through the enrollment form.</p>
      )}

      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-surface p-3">
          <p className="text-lg font-semibold text-ink">{data.usage.used}</p>
          <p className="text-xs text-muted">Demos used</p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-lg font-semibold text-ink">{data.usage.initialPaid ? data.usage.includedRemaining : "—"}</p>
          <p className="text-xs text-muted">Included left</p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-lg font-semibold text-ink">{formatMoney(data.paidTotalMinor)}</p>
          <p className="text-xs text-muted">Demo fees paid</p>
        </div>
      </div>
      {!data.nextQuote.ok ? <p className="mt-2 text-xs text-muted">Next demo: {data.nextQuote.reason}</p> : null}

      {links ? (
        <div className="mt-4 space-y-2 rounded-xl bg-lime-soft p-3 text-xs">
          {links.paymentError ? <p className="text-warning">{links.paymentError}</p> : null}
          {[["Payment link", links.payUrl], ["Family status page", links.statusUrl]].map(([label, url]) =>
            url ? (
              <div key={label} className="flex items-center gap-2">
                <span className="w-28 shrink-0 text-muted">{label}</span>
                <code className="min-w-0 flex-1 truncate rounded bg-white px-2 py-1">{url}</code>
                <button type="button" aria-label={`Copy ${label}`} className="rounded-full p-1.5 hover:bg-white" onClick={() => void copy(url)}>
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            ) : null,
          )}
        </div>
      ) : null}

      {data.bookings.length > 0 ? (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {data.bookings.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/demo-bookings?open=${b.id}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm hover:bg-surface">
                <span>
                  <span className="font-medium text-ink">{b.number}</span>
                  <span className="ml-2 text-xs text-muted">
                    {DEMO_TIER_LABEL[b.tier]} · {b.feeMinor > 0 ? formatMoney(b.feeMinor, b.currency) : "no charge"}
                    {b.refundedAt ? " · refunded" : b.paidAt ? " · paid" : b.feeMinor > 0 ? " · unpaid" : ""}
                  </span>
                </span>
                <BookingStatusPill status={b.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </DetailSection>
  );
}
