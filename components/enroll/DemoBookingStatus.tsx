"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarCheck2, CheckCircle2, Clock3, CreditCard, Loader2, PhoneCall, RefreshCw, Video, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { toastError } from "@/lib/toast";
import { formatMinorAmount } from "@/lib/demo-bookings/pricing";

type View = {
  number: string;
  status: "PAYMENT_PENDING" | "AWAITING_COUNSELLOR" | "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  statusLabel: string;
  feeMinor: number;
  currency: string;
  explanation: string;
  paid: boolean;
  refunded: boolean;
  lastPaymentFailed: string | null;
  subjects: string[];
  studentName: string;
  parentFirstName: string | null;
  phone: string;
  planName: string | null;
  scheduled: { when: string; durationMinutes: number; teacher: string; meetingUrl: string | null } | null;
  usage: { used: number; includedRemaining: number; includedDemos: number };
  another: { ok: true; feeMinor: number; currency: string; explanation: string } | { ok: false; reason: string };
};

const RZP_KEYS = [
  "razorpay_payment_id",
  "razorpay_payment_link_id",
  "razorpay_payment_link_reference_id",
  "razorpay_payment_link_status",
  "razorpay_signature",
] as const;

/**
 * The family's booking page. Everything shown comes from our records; the
 * Razorpay redirect parameters are sent to the server to verify, never
 * trusted here. While a payment is "pending" right after returning from
 * Razorpay, it re-checks a few times (the webhook may land a moment later).
 */
export function DemoBookingStatus({ bookingId }: { bookingId: string }) {
  const searchParams = useSearchParams();
  // Captured once: the address bar is cleaned after verification.
  const [token] = useState(() => searchParams.get("t"));
  const [rzp] = useState(() => {
    const out: Record<string, string> = {};
    for (const k of RZP_KEYS) {
      const v = searchParams.get(k);
      if (v) out[k] = v;
    }
    return out;
  });
  const returned = Object.keys(rzp).length > 0;
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const error = token ? loadError : "This booking link is incomplete. Please use the link from your email or message.";
  const [busy, setBusy] = useState<null | "pay" | "another">(null);
  const [polls, setPolls] = useState(0);

  const refresh = useCallback(
    async (t: string) => {
      const res = await fetch(`/api/enroll/demo/${bookingId}?t=${encodeURIComponent(t)}`, { cache: "no-store" });
      if (res.status === 404) throw new Error("This booking link isn't valid any more. Please use the latest link we sent you.");
      if (!res.ok) throw new Error("We couldn't load your booking. Please refresh.");
      setView((await res.json()) as View);
    },
    [bookingId],
  );

  useEffect(() => {
    if (!token) return;
    const t = token;
    (async () => {
      try {
        if (returned) {
          const body: Record<string, string> = { t, ...rzp };
          const res = await fetch(`/api/enroll/demo/${bookingId}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (res.ok) setView(((await res.json()) as { booking: View }).booking);
          else await refresh(t);
          // Drop the payment parameters from the address bar (keep the token).
          window.history.replaceState(null, "", `${window.location.pathname}?t=${encodeURIComponent(t)}`);
        } else {
          await refresh(t);
        }
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Something went wrong.");
      }
    })();
  }, [bookingId, refresh, token, returned, rzp]);

  // Right after returning from Razorpay, wait briefly for the webhook.
  useEffect(() => {
    if (!returned || !token || !view || view.status !== "PAYMENT_PENDING" || polls >= 6) return;
    const id = setTimeout(() => {
      setPolls((n) => n + 1);
      void refresh(token).catch(() => undefined);
    }, 3000);
    return () => clearTimeout(id);
  }, [returned, token, view, refresh, polls]);

  async function pay() {
    if (!token) return;
    setBusy("pay");
    try {
      const res = await fetch(`/api/enroll/demo/${bookingId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ t: token }),
      });
      const data = (await res.json().catch(() => ({}))) as { payUrl?: string | null; error?: string };
      if (!res.ok) throw new Error(data.error || "We couldn't open the payment page.");
      if (data.payUrl) window.location.assign(data.payUrl);
      else await refresh(token);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function another() {
    if (!token || !view) return;
    setBusy("another");
    try {
      const res = await fetch(`/api/enroll/demo/${bookingId}/another`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ t: token, subjects: view.subjects }),
      });
      const data = (await res.json().catch(() => ({}))) as { statusUrl?: string; payUrl?: string | null; paymentError?: string | null; error?: string };
      if (!res.ok) throw new Error(data.error || "We couldn't book another demo.");
      if (data.payUrl) window.location.assign(data.payUrl);
      else if (data.statusUrl) window.location.assign(data.statusUrl);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  if (error) {
    return (
      <div className="rounded-[28px] border border-border bg-white p-8 text-center">
        <XCircle className="mx-auto h-10 w-10 text-error" aria-hidden />
        <p className="mt-3 text-sm text-muted">{error}</p>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-[28px] border border-border bg-white p-10 text-sm text-muted" aria-busy="true">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {returned ? "Confirming your payment…" : "Loading your booking…"}
      </div>
    );
  }

  const money = (m: number, c = view.currency) => formatMinorAmount(m, c);
  const steps = [
    { label: view.feeMinor > 0 ? "Demo fee paid" : "Demo confirmed", done: view.status !== "PAYMENT_PENDING" && view.status !== "CANCELLED", icon: CreditCard },
    { label: "Counsellor calls you", done: ["SCHEDULED", "COMPLETED", "NO_SHOW"].includes(view.status), icon: PhoneCall },
    { label: "Demo scheduled", done: ["SCHEDULED", "COMPLETED", "NO_SHOW"].includes(view.status), icon: CalendarCheck2 },
    { label: "Demo done", done: view.status === "COMPLETED", icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-[28px] border border-border bg-white p-6 shadow-lift sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Demo booking {view.number}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{view.studentName}&apos;s demo class</h1>
            <p className="mt-1 text-sm text-muted">
              {[view.subjects.join(", "), view.planName ? `Interested in ${view.planName}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-bold",
              view.status === "CANCELLED" ? "bg-error-soft text-error" : view.status === "PAYMENT_PENDING" ? "bg-warning-soft text-warning" : "bg-lime-soft text-lime-deep",
            )}
          >
            {view.statusLabel}
          </span>
        </div>

        {view.status !== "CANCELLED" ? (
          <ol className="mt-6 grid grid-cols-2 gap-2">
            {steps.map((s) => (
              <li key={s.label} className={cn("flex items-center gap-2 rounded-2xl p-3 text-xs font-semibold", s.done ? "bg-ink text-white" : "bg-surface text-muted")}>
                <s.icon className={cn("h-4 w-4 shrink-0", s.done ? "text-lime-ink" : "")} aria-hidden />
                {s.label}
              </li>
            ))}
          </ol>
        ) : null}

        {view.status === "PAYMENT_PENDING" ? (
          <div className="mt-6 rounded-3xl bg-surface p-5">
            <p className="text-lg font-extrabold text-ink">{money(view.feeMinor)} due</p>
            <p className="mt-1 text-sm text-muted">{view.explanation}</p>
            {returned && polls < 6 && !view.lastPaymentFailed ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Checking with the bank — this can take a few seconds.
              </p>
            ) : null}
            {view.lastPaymentFailed ? <p className="mt-3 rounded-2xl bg-error-soft p-3 text-sm text-error">Last attempt: {view.lastPaymentFailed}</p> : null}
            <button
              type="button"
              onClick={() => void pay()}
              disabled={busy !== null}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-gradient text-sm font-extrabold text-white disabled:opacity-50 sm:w-auto sm:px-8"
            >
              {busy === "pay" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : view.lastPaymentFailed ? <RefreshCw className="h-4 w-4" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
              {view.lastPaymentFailed ? "Retry payment" : `Pay ${money(view.feeMinor)} securely`}
            </button>
          </div>
        ) : null}

        {view.status === "AWAITING_COUNSELLOR" ? (
          <div className="mt-6 rounded-3xl bg-lime-soft p-5">
            <p className="flex items-center gap-2 font-extrabold text-ink">
              <Clock3 className="h-5 w-5 text-lime-deep" aria-hidden /> {view.paid ? "Payment received — thank you!" : "Your demo is confirmed."}
            </p>
            <p className="mt-1 text-sm text-ink/75">
              Our counselling team will call you on <strong>{view.phone}</strong> to fix a demo time that suits {view.studentName}.
            </p>
          </div>
        ) : null}

        {view.scheduled ? (
          <div className="mt-6 rounded-3xl bg-ink p-5 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-lime-ink">Scheduled</p>
            <p className="mt-1 text-lg font-extrabold">{view.scheduled.when}</p>
            <p className="text-sm text-white/70">
              {view.scheduled.durationMinutes} minutes with {view.scheduled.teacher}
            </p>
            {view.scheduled.meetingUrl ? (
              <a href={view.scheduled.meetingUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-lime-ink px-5 text-sm font-extrabold text-ink">
                <Video className="h-4 w-4" aria-hidden /> Join link
              </a>
            ) : null}
          </div>
        ) : null}

        {view.status === "CANCELLED" ? (
          <p className="mt-6 rounded-3xl bg-surface p-5 text-sm text-muted">
            This booking was cancelled.{view.paid && !view.refunded ? " If a fee was paid, our team will contact you about it." : ""}
          </p>
        ) : null}
      </div>

      <div className="rounded-[28px] border border-border bg-white p-6 sm:p-8">
        <h2 className="text-base font-extrabold text-ink">Your demos</h2>
        <p className="mt-1 text-sm text-muted">
          {view.usage.used} used
          {view.usage.includedRemaining > 0 ? ` · ${view.usage.includedRemaining} more included at no charge` : ""}
        </p>
        {view.another.ok ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink">
              Another demo: <strong>{view.another.feeMinor > 0 ? money(view.another.feeMinor, view.another.currency) : "no charge"}</strong>
              <span className="block text-xs text-muted">{view.another.explanation}</span>
            </p>
            <button
              type="button"
              onClick={() => void another()}
              disabled={busy !== null || view.status === "PAYMENT_PENDING"}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink/20 px-5 text-sm font-bold text-ink hover:border-ink/50 disabled:opacity-50"
            >
              {busy === "another" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CalendarCheck2 className="h-4 w-4" aria-hidden />}
              Book another demo
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">{view.another.reason}</p>
        )}
      </div>
    </div>
  );
}
