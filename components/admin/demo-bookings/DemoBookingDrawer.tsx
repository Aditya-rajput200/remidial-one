"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus, Copy, ExternalLink, Loader2, MessageCircle, Phone, X } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { DetailSection, Facts, formatDate, formatMoney, stageLabel } from "@/components/admin/leads/LeadUi";
import { DEMO_BOOKING_STATUS_LABEL, DEMO_TIER_LABEL, type DemoBookingStatusKey, type DemoTier } from "@/lib/demo-bookings/pricing";

export type DemoBookingRow = {
  id: string;
  number: string;
  bookingNumber: number;
  tier: DemoTier;
  feeMinor: number;
  currency: string;
  status: DemoBookingStatusKey;
  subjects: string[];
  source: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  rescheduled: boolean;
  assignedCounselor: { id: string; name: string } | null;
  demoClass: { id: string; scheduledAt: string; status: string; rescheduledFromId: string | null; mentor: { user: { name: string } } } | null;
  lead: {
    id: string;
    leadNumber: number;
    studentName: string;
    parentName: string;
    phone: string;
    whatsapp: string | null;
    email: string | null;
    classBand: string | null;
    board: string | null;
    selectedPlan: unknown;
    stage: string;
  };
  payments: { status: string; failureReason?: string | null }[];
};

type Detail = Omit<DemoBookingRow, "payments" | "lead"> & {
  preferredNote: string | null;
  internalNotes: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  demoClassId: string | null;
  payments: {
    id: string;
    amountMinor: number;
    currency: string;
    status: string;
    providerLinkUrl: string | null;
    providerPaymentId: string | null;
    failureReason: string | null;
    verifiedAt: string | null;
    refundedMinor: number | null;
    createdAt: string;
  }[];
  lead: DemoBookingRow["lead"] & {
    school: string | null;
    city: string | null;
    state: string | null;
    subjects: string[];
    classesPerWeek: number | null;
    preferredDays: string[];
    preferredTime: string | null;
    convertedStudent: { studentCode: string } | null;
  };
  usage: { used: number; initialPaid: boolean; includedUsed: number; includedRemaining: number; additionalUsed: number };
  nextQuote: { ok: true; feeMinor: number; currency: string; explanation: string } | { ok: false; reason: string };
  history: { id: string; number: string; tier: DemoTier; status: DemoBookingStatusKey; feeMinor: number; paidAt: string | null; createdAt: string }[];
};

const PILL: Record<DemoBookingStatusKey, string> = {
  PAYMENT_PENDING: "bg-warning-soft text-warning",
  AWAITING_COUNSELLOR: "bg-lime-soft text-lime-deep",
  SCHEDULED: "bg-ink text-white",
  COMPLETED: "bg-success-soft text-success",
  CANCELLED: "bg-error-soft text-error",
  NO_SHOW: "bg-surface-alt text-muted",
};

export function BookingStatusPill({ status, rescheduled }: { status: DemoBookingStatusKey; rescheduled?: boolean }) {
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", PILL[status])}>
      {DEMO_BOOKING_STATUS_LABEL[status]}
      {rescheduled && status === "SCHEDULED" ? " · rescheduled" : ""}
    </span>
  );
}

const PAYMENT_LABEL: Record<string, string> = { CREATED: "Link sent", PENDING: "In progress", PAID: "Paid", FAILED: "Failed", REFUNDED: "Refunded" };

export function DemoBookingDrawer({
  id,
  canManage,
  counselors,
  onClose,
  onChanged,
}: {
  id: string;
  canManage: boolean;
  counselors: { id: string; name: string }[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data, error, mutate } = useApi<Detail>(`/api/admin/demo-bookings/${id}`);
  // null = not edited, show the saved notes.
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [shareLink, setShareLink] = useState<{ payUrl: string | null; statusUrl: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function patch(body: Record<string, unknown>, label: string) {
    setBusy(label);
    try {
      const res = await fetch(`/api/admin/demo-bookings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { issues?: { message: string }[] }).issues?.[0]?.message || (json as { error?: string }).error || "Couldn't save.");
      mutate(json as Detail);
      if (body.action === "notes") setNotesDraft(null);
      onChanged();
      toast.success(label);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function resendLink() {
    setBusy("link");
    try {
      const res = await fetch(`/api/admin/demo-bookings/${id}/payment-link`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { payUrl?: string | null; statusUrl?: string; error?: string };
      if (!res.ok) throw new Error(json.error || "Couldn't create the payment link.");
      setShareLink({ payUrl: json.payUrl ?? null, statusUrl: json.statusUrl ?? "" });
      onChanged();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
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

  const wa = data ? (data.lead.whatsapp ?? data.lead.phone).replace(/\D/g, "") : "";
  const plan = (data?.lead.selectedPlan as { name?: string; rateMinor?: number | null; currency?: string; classGroupLabel?: string } | null) ?? null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Demo booking">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-surface shadow-lift">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">{data?.number ?? "Demo booking"}</p>
            <p className="truncate text-lg font-semibold text-ink">{data?.lead.studentName ?? "Loading…"}</p>
          </div>
          <div className="flex items-center gap-2">
            {data ? <BookingStatusPill status={data.status} rescheduled={data.rescheduled} /> : null}
            <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-surface" aria-label="Close">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>

        {error ? (
          <p className="p-6 text-sm text-error">Couldn&apos;t load this booking.</p>
        ) : !data ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            {/* Next action */}
            {canManage && data.status === "AWAITING_COUNSELLOR" ? (
              <div className="flex flex-col gap-3 rounded-2xl bg-ink p-4 text-white sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm">
                  <strong className="text-lime-ink">{data.paidAt ? "Paid." : "Confirmed."}</strong> Call the family, then schedule the demo with a teacher.
                </p>
                <Link
                  href={`/admin/leads/${data.lead.id}/book-demo?booking=${data.id}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-lime-ink px-4 text-sm font-bold text-ink"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden /> Schedule demo
                </Link>
              </div>
            ) : null}
            {canManage && data.status === "PAYMENT_PENDING" ? (
              <div className="rounded-2xl border border-warning/30 bg-warning-soft p-4">
                <p className="text-sm text-ink">
                  Waiting for {formatMoney(data.feeMinor, data.currency)}.
                  {data.payments[0]?.status === "FAILED" ? ` Last attempt failed: ${data.payments[0].failureReason ?? "unknown reason"}.` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => void resendLink()}
                  disabled={busy !== null}
                  className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Get a fresh payment link
                </button>
                {shareLink ? (
                  <div className="mt-3 space-y-2 text-xs">
                    {shareLink.payUrl ? (
                      <div className="flex items-center gap-2">
                        <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2 py-1.5">{shareLink.payUrl}</code>
                        <button type="button" onClick={() => void copy(shareLink.payUrl!)} className="rounded-full p-2 hover:bg-white" aria-label="Copy payment link">
                          <Copy className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    ) : null}
                    <p className="text-muted">The family&apos;s status page (old status links stop working):</p>
                    <div className="flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2 py-1.5">{shareLink.statusUrl}</code>
                      <button type="button" onClick={() => void copy(shareLink.statusUrl)} className="rounded-full p-2 hover:bg-white" aria-label="Copy status link">
                        <Copy className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <DetailSection
              title="Family"
              action={
                <Link href={`/admin/leads/${data.lead.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-ink underline-offset-2 hover:underline">
                  Lead L-{String(data.lead.leadNumber).padStart(5, "0")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            >
              <Facts
                items={[
                  { label: "Student", value: `${data.lead.studentName}${data.lead.convertedStudent ? ` · ID ${data.lead.convertedStudent.studentCode}` : ""}` },
                  { label: "Parent", value: data.lead.parentName || "—" },
                  {
                    label: "Phone",
                    value: (
                      <span className="flex flex-wrap items-center gap-3">
                        <a href={`tel:${data.lead.phone}`} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                          <Phone className="h-3.5 w-3.5" aria-hidden /> {data.lead.phone}
                        </a>
                        {wa.length >= 10 ? (
                          <a href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-lime-deep underline-offset-2 hover:underline">
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                          </a>
                        ) : null}
                      </span>
                    ),
                  },
                  { label: "Email", value: data.lead.email ?? "—" },
                  { label: "Class / board", value: [data.lead.classBand, data.lead.board].filter(Boolean).join(" · ") || "—" },
                  { label: "Location", value: [data.lead.city, data.lead.state].filter(Boolean).join(", ") || "—" },
                  { label: "Selected plan", value: plan?.name ? `${plan.name}${plan.rateMinor ? ` · ${formatMoney(plan.rateMinor, plan.currency)}/h` : ""}` : "Not chosen" },
                  { label: "Weekly", value: data.lead.classesPerWeek ? `${data.lead.classesPerWeek}/week · ${data.lead.preferredDays.join(", ")}${data.lead.preferredTime ? ` · ${data.lead.preferredTime}` : ""}` : "—" },
                  { label: "Lead stage", value: stageLabel(data.lead.stage) },
                ]}
              />
            </DetailSection>

            <DetailSection title="Booking & allowance">
              <Facts
                items={[
                  { label: "Pricing", value: DEMO_TIER_LABEL[data.tier] },
                  { label: "Fee", value: data.feeMinor > 0 ? formatMoney(data.feeMinor, data.currency) : "No charge" },
                  { label: "Payment", value: data.refundedAt ? `Refunded ${formatDate(data.refundedAt)}` : data.paidAt ? `Paid ${formatDate(data.paidAt, true)}` : data.feeMinor > 0 ? "Not paid" : "Not needed" },
                  { label: "Booked", value: `${formatDate(data.createdAt, true)}${data.source ? ` · ${data.source}` : ""}` },
                  { label: "Subjects", value: data.subjects.join(", ") || "—" },
                  { label: "Family's timing note", value: data.preferredNote ?? "—" },
                  { label: "Demos used", value: String(data.usage.used) },
                  { label: "Included demos left", value: data.usage.initialPaid ? String(data.usage.includedRemaining) : "Initial fee not paid yet" },
                  { label: "Next demo would cost", value: data.nextQuote.ok ? (data.nextQuote.feeMinor > 0 ? formatMoney(data.nextQuote.feeMinor, data.nextQuote.currency) : "No charge") : data.nextQuote.reason },
                  ...(data.cancelledAt ? [{ label: "Cancelled", value: `${formatDate(data.cancelledAt, true)} — ${data.cancelReason ?? ""}` }] : []),
                ]}
              />
              {data.demoClass ? (
                <div className="mt-4 rounded-xl bg-surface p-3 text-sm">
                  <p className="font-medium text-ink">
                    Demo {data.demoClass.status.toLowerCase()} · {formatDate(data.demoClass.scheduledAt, true)} with {data.demoClass.mentor.user.name}
                  </p>
                  <Link href="/admin/demos" className="text-xs text-muted underline">
                    Reschedule, complete or record feedback in Demo classes
                  </Link>
                </div>
              ) : null}
            </DetailSection>

            <DetailSection title="Payments">
              {data.payments.length === 0 ? (
                <p className="text-sm text-muted">No payment attempts{data.feeMinor === 0 ? " — this booking had no charge." : " yet."}</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {data.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        <span className="font-medium text-ink">{formatMoney(p.amountMinor, p.currency)}</span>
                        <span className="ml-2 text-xs text-muted">{formatDate(p.createdAt, true)}</span>
                        {p.failureReason ? <span className="block text-xs text-error">{p.failureReason}</span> : null}
                        {p.providerPaymentId ? <span className="block text-xs text-muted">{p.providerPaymentId}</span> : null}
                      </span>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.status === "PAID" ? "bg-success-soft text-success" : p.status === "FAILED" ? "bg-error-soft text-error" : "bg-surface-alt text-muted")}>
                        {PAYMENT_LABEL[p.status] ?? p.status}
                        {p.refundedMinor ? ` · ${formatMoney(p.refundedMinor, p.currency)} refunded` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {data.history.length > 1 ? (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-semibold text-muted">All demo bookings for this student</p>
                  <ul className="space-y-1 text-xs">
                    {data.history.map((h) => (
                      <li key={h.id} className={cn("flex justify-between gap-2", h.id === data.id && "font-semibold text-ink")}>
                        <span>
                          {h.number} · {DEMO_TIER_LABEL[h.tier]}
                        </span>
                        <span className="text-muted">
                          {h.feeMinor > 0 ? formatMoney(h.feeMinor, data.currency) : "₹0"} · {DEMO_BOOKING_STATUS_LABEL[h.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </DetailSection>

            {canManage ? (
              <DetailSection title="Counsellor & notes">
                <label className="text-xs text-muted" htmlFor="db-counselor">
                  Assigned counsellor
                </label>
                <select
                  id="db-counselor"
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm"
                  value={data.assignedCounselor?.id ?? ""}
                  disabled={busy !== null}
                  onChange={(e) => void patch({ action: "assign", assignedCounselorId: e.target.value || null }, "Counsellor updated")}
                >
                  <option value="">Unassigned</option>
                  {counselors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <label className="mt-4 block text-xs text-muted" htmlFor="db-notes">
                  Internal notes (staff only)
                </label>
                <textarea id="db-notes" rows={4} maxLength={4000} className="mt-1 w-full rounded-xl border border-border bg-white p-3 text-sm" value={notesDraft ?? data.internalNotes ?? ""} onChange={(e) => setNotesDraft(e.target.value)} />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={busy !== null || notesDraft === null || notesDraft === (data.internalNotes ?? "")}
                    onClick={() => void patch({ action: "notes", internalNotes: notesDraft ?? "" }, "Notes saved")}
                    className="h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Save notes
                  </button>
                </div>
              </DetailSection>
            ) : null}

            {canManage && !["CANCELLED", "COMPLETED", "NO_SHOW"].includes(data.status) ? (
              <div className="rounded-2xl border border-error/20 bg-white p-4">
                {!showCancel ? (
                  <button type="button" onClick={() => setShowCancel(true)} className="text-sm font-semibold text-error">
                    Cancel this booking…
                  </button>
                ) : (
                  <div className="space-y-2">
                    <label htmlFor="db-cancel" className="text-sm font-medium text-ink">
                      Reason for cancelling
                    </label>
                    <input id="db-cancel" className="h-11 w-full rounded-xl border border-border px-3 text-sm" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                    <p className="text-xs text-muted">
                      {data.demoClass?.status === "SCHEDULED" ? "The scheduled demo is cancelled too and the family and teacher are emailed. " : ""}
                      {data.paidAt ? "A paid fee is not refunded automatically — refund it in the Razorpay dashboard if due." : ""}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy !== null || cancelReason.trim().length < 3}
                        onClick={() => void patch({ action: "cancel", reason: cancelReason }, "Booking cancelled")}
                        className="h-10 rounded-full bg-error px-4 text-sm font-semibold text-white disabled:opacity-40"
                      >
                        Confirm cancel
                      </button>
                      <button type="button" onClick={() => setShowCancel(false)} className="h-10 rounded-full px-4 text-sm text-muted hover:bg-surface">
                        Keep booking
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
