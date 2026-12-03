"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronDown, Download, Receipt, RefreshCw, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { ParentChildPicker, useParentChildren } from "@/components/dashboard/ParentChildPicker";
import { CreditBar, CYCLE_TEXT, inr, shortDate, StatusPill, dateTime } from "@/components/billing/format";
import { useRazorpayCheckout } from "@/components/billing/useRazorpayCheckout";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";

type Pkg = {
  id: string;
  name: string;
  planId: string | null;
  status: string;
  billingCycle: string | null;
  classesPurchased: number;
  classesUsed: number;
  classesScheduled: number;
  classesRemaining: number;
  originalMinor: number;
  discountMinor: number;
  finalMinor: number;
  purchasedAt: string;
  validUntil: string | null;
  paymentDueDate: string | null;
  canRenew: boolean;
  renewalPaid: boolean;
  payLinkUrl: string | null;
};
type Plan = {
  id: string;
  name: string;
  description: string | null;
  billingCycle: string;
  classCount: number;
  validityDays: number;
  classDurationMinutes: number;
  subjects: string[];
  originalMinor: number;
  discountMinor: number;
  finalMinor: number;
  perClassMinor: number;
};
type Overview = {
  student: { id: string; code: string; name: string; grade: string | null; teachers: { subject: string; teacher: string }[] };
  wallet: { available: number; purchased: number; consumed: number; reserved: number; ledgerTracked: boolean };
  current: Pkg | null;
  packages: Pkg[];
  outstandingMinor: number;
  nextDue: { date: string; amountMinor: number; label: string; kind: "REQUESTED" | "RENEWAL" } | null;
  payments: { id: string; status: string; amountMinor: number; refundedMinor: number; method: string | null; packageName: string; billingCycle: string | null; paidAt: string | null; createdAt: string; reference: string | null; invoice: { id: string; number: string } | null }[];
  reminders: { kind: string; sentAt: string | null; subject: string | null }[];
  plans: Plan[];
  gateway: { configured: boolean; testMode: boolean };
  canPay: boolean;
};

export default function ParentPaymentsPage() {
  const { children, selectedId, choose } = useParentChildren();
  const key = selectedId ? `/api/billing/students/${selectedId}` : null;
  const { data, error, refresh } = useApi<Overview>(key);
  const { start, busy } = useRazorpayCheckout();
  const [shopOpen, setShopOpen] = useState(false);
  const [renewing, setRenewing] = useState<Pkg | null>(null);

  async function pay(planId: string, promoCode: string | null, renewalOfId: string | null) {
    if (!selectedId) return;
    const outcome = await start({ studentId: selectedId, planId, promoCode, renewalOfId });
    if (outcome.kind === "paid") {
      toast.success("Payment successful — classes added.");
      setShopOpen(false);
      setRenewing(null);
    } else if (outcome.kind === "pending") {
      toast.message("Payment received by the bank. We'll confirm it in a few minutes — no need to pay again.");
    } else if (outcome.kind === "failed") {
      toastError(new Error(outcome.message), outcome.message);
    }
    await refresh();
  }

  const current = data?.current ?? null;
  const renewPlanId = renewing ? data?.plans.find((p) => p.id === renewing.planId)?.id ?? null : null;

  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-0">
      <PageHeader title="Fees & classes" description="Classes left, what's due and every payment — paid securely through Razorpay." />
      <ParentChildPicker childList={children} selectedId={selectedId} onChoose={choose} />

      {data?.gateway.testMode ? (
        <p className="rounded-xl bg-warning-soft px-4 py-2 text-sm text-warning">Test mode — payments here are not real money.</p>
      ) : null}
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {selectedId && !data && !error ? <SkeletonList rows={3} /> : null}

      {data ? (
        <>
          {/* --- Hero: the three things parents look for ------------------- */}
          <section className="rounded-3xl bg-ink p-5 text-white sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-sm text-white/60">
                  {data.student.name} · {data.student.code}
                  {data.student.grade ? ` · ${data.student.grade}` : ""}
                </div>
                <div className="mt-2 flex items-end gap-2">
                  <span className="text-5xl font-bold leading-none text-lime-ink">{data.wallet.ledgerTracked ? data.wallet.available : current?.classesRemaining ?? 0}</span>
                  <span className="pb-1 text-white/70">classes left</span>
                </div>
                {data.wallet.reserved > 0 ? <div className="mt-1 text-xs text-white/60">{data.wallet.reserved} already booked on the timetable</div> : null}
              </div>
              <div className="min-w-[180px] rounded-2xl bg-white/10 p-4">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <CalendarClock className="h-3.5 w-3.5" /> Next payment
                </div>
                {data.nextDue ? (
                  <>
                    <div className="mt-1 text-lg font-semibold">{inr(data.nextDue.amountMinor)}</div>
                    <div className="text-xs text-white/70">
                      {data.nextDue.kind === "RENEWAL" ? "Renews" : "Due"} {shortDate(data.nextDue.date)}
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-sm text-white/80">Nothing due</div>
                )}
              </div>
            </div>
            {current ? <CreditBar className="mt-5 [&_*]:text-white/70" total={current.classesPurchased} used={current.classesUsed} /> : null}
            <div className="mt-5 flex flex-wrap gap-2">
              {data.packages.filter((p) => p.payLinkUrl).map((p) => (
                <Button key={p.id} href={p.payLinkUrl!} target="_blank" rel="noopener noreferrer" variant="primary-lime" size="md">
                  Pay {inr(p.finalMinor)} now
                </Button>
              ))}
              {data.canPay && current?.canRenew && data.plans.some((p) => p.id === current.planId) ? (
                <Button variant="primary-lime" size="md" onClick={() => setRenewing(current)} disabled={busy || !data.gateway.configured}>
                  <RefreshCw className="h-4 w-4" /> Renew package
                </Button>
              ) : null}
              {data.canPay && data.plans.length > 0 ? (
                <Button variant="secondary-outline" size="md" className="border-white/30 text-white hover:border-white/60" onClick={() => setShopOpen((v) => !v)}>
                  <Sparkles className="h-4 w-4" /> Buy new package
                </Button>
              ) : null}
            </div>
            {!data.gateway.configured && data.canPay ? <p className="mt-3 text-xs text-white/60">Online payment isn&apos;t switched on yet — your counsellor will share a payment link.</p> : null}
          </section>

          {/* --- Checkout sheets ------------------------------------------- */}
          {renewing && renewPlanId ? (
            <PlanCheckout
              studentId={data.student.id}
              plan={data.plans.find((p) => p.id === renewPlanId)!}
              title={`Renew ${renewing.name}`}
              note={renewing.validUntil && new Date(renewing.validUntil) > new Date() ? `Your new period starts when the current one ends (${shortDate(renewing.validUntil)}), so you lose nothing by renewing early.` : undefined}
              busy={busy}
              onPay={(promo) => pay(renewPlanId, promo, renewing.id)}
              onClose={() => setRenewing(null)}
            />
          ) : null}
          {shopOpen ? <PlanShop data={data} busy={busy} onPay={(planId, promo) => pay(planId, promo, null)} onClose={() => setShopOpen(false)} /> : null}

          {/* --- Current package ------------------------------------------- */}
          {current ? (
            <section className="rounded-2xl border border-border bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-ink">{current.name}</h2>
                  <p className="text-sm text-muted">{current.billingCycle ? CYCLE_TEXT[current.billingCycle] : "Package"} · bought {shortDate(current.purchasedAt)}</p>
                </div>
                <StatusPill status={current.status} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fig label="Total classes" value={current.classesPurchased} />
                <Fig label="Used" value={current.classesUsed} />
                <Fig label="Remaining" value={current.classesRemaining} strong />
                <Fig label="Valid until" value={shortDate(current.validUntil)} />
                <Fig label="Original price" value={inr(current.originalMinor)} />
                <Fig label="Discount" value={current.discountMinor > 0 ? `− ${inr(current.discountMinor)}` : "—"} />
                <Fig label="Paid" value={inr(current.finalMinor)} />
                <Fig label="Booked ahead" value={current.classesScheduled} />
              </dl>
              {data.student.teachers.length > 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Teachers: {data.student.teachers.map((t) => `${t.teacher} (${t.subject})`).join(", ")}
                </p>
              ) : null}
            </section>
          ) : (
            <EmptyState
              icon={Wallet}
              title="No active package"
              description={data.canPay && data.plans.length ? "Choose a plan above to start classes." : "Your counsellor will share package options with you."}
            />
          )}

          {/* --- Earlier / pending packages -------------------------------- */}
          {data.packages.filter((p) => p.id !== current?.id).length > 0 ? (
            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="font-semibold text-ink">Other packages</h2>
              <ul className="mt-3 divide-y divide-border">
                {data.packages
                  .filter((p) => p.id !== current?.id)
                  .map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div>
                        <div className="font-medium text-ink">{p.name}</div>
                        <div className="text-muted">
                          {p.classesRemaining}/{p.classesPurchased} left · {p.validUntil ? `until ${shortDate(p.validUntil)}` : p.paymentDueDate ? `due ${shortDate(p.paymentDueDate)}` : inr(p.finalMinor)}
                        </div>
                      </div>
                      <StatusPill status={p.status} />
                    </li>
                  ))}
              </ul>
            </section>
          ) : null}

          {/* --- Payment history ------------------------------------------- */}
          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <Receipt className="h-4 w-4" /> Payment history
            </h2>
            {data.payments.length === 0 ? (
              <p className="mt-3 text-sm text-muted-2">No payments yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {data.payments.map((p) => (
                  <PaymentRow key={p.id} p={p} />
                ))}
              </ul>
            )}
          </section>

          {data.reminders.length > 0 ? (
            <section className="rounded-2xl border border-border bg-white p-5 text-sm">
              <h2 className="font-semibold text-ink">Recent reminders</h2>
              <ul className="mt-2 space-y-1 text-muted">
                {data.reminders.map((r, i) => (
                  <li key={i}>
                    {r.subject} · {dateTime(r.sentAt)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <p className="flex items-center gap-1.5 text-xs text-muted-2">
            <ShieldCheck className="h-3.5 w-3.5" /> Payments are processed by Razorpay. Remedial One never sees your card or UPI PIN.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Fig({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("rounded-xl bg-surface p-3", strong && "bg-lime-soft")}>
      <dt className="text-xs text-muted-2">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink">{value}</dd>
    </div>
  );
}

function PaymentRow({ p }: { p: Overview["payments"][number] }) {
  const [open, setOpen] = useState(false);
  const { data } = useApi<{ payment: { events: { toStatus: string; note: string | null; createdAt: string }[]; failureReason: string | null } }>(open ? `/api/payments/${p.id}` : null);
  return (
    <li className="py-3 text-sm">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="min-w-0">
          <span className="block font-medium text-ink">{p.packageName}</span>
          <span className="block text-muted">{dateTime(p.paidAt ?? p.createdAt)}{p.method ? ` · ${p.method.toUpperCase()}` : ""}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="font-semibold text-ink">{inr(p.amountMinor)}</span>
          <StatusPill status={p.status} />
          <ChevronDown className={cn("h-4 w-4 text-muted transition", open && "rotate-180")} />
        </span>
      </button>
      {open ? (
        <div className="mt-3 rounded-xl bg-surface p-3 text-xs text-muted">
          {p.reference ? <div>Payment reference: <span className="font-mono text-ink">{p.reference}</span></div> : null}
          {p.refundedMinor > 0 ? <div>Refunded: {inr(p.refundedMinor)}</div> : null}
          {data?.payment.failureReason ? <div className="text-error">{data.payment.failureReason}</div> : null}
          {data?.payment.events.length ? (
            <ol className="mt-2 space-y-0.5">
              {data.payment.events.map((e, i) => (
                <li key={i}>
                  {dateTime(e.createdAt)} — <StatusPill status={e.toStatus} className="px-1.5 py-0 text-[10px]" /> {e.note ?? ""}
                </li>
              ))}
            </ol>
          ) : null}
          {p.invoice ? (
            <Link href={`/payments/receipt/${p.invoice.id}`} className="mt-2 inline-flex items-center gap-1 font-semibold text-ink underline" target="_blank">
              <Download className="h-3.5 w-3.5" /> Invoice {p.invoice.number}
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function PlanShop({ data, busy, onPay, onClose }: { data: Overview; busy: boolean; onPay: (planId: string, promo: string | null) => void; onClose: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const cycles = ["SINGLE_CLASS", "WEEKLY", "MONTHLY", "PREPAID"].filter((c) => data.plans.some((p) => p.billingCycle === c));
  const plan = data.plans.find((p) => p.id === selected) ?? null;
  return (
    <section className="rounded-2xl border border-lime/30 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink">Choose a plan for {data.student.name}</h2>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink">Close</button>
      </div>
      {cycles.map((c) => (
        <div key={c} className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-2">{CYCLE_TEXT[c]}</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {data.plans
              .filter((p) => p.billingCycle === c)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelected(p.id)}
                  className={cn("rounded-2xl border p-4 text-left transition", selected === p.id ? "border-lime bg-lime-soft/50" : "border-border hover:border-border-strong")}
                >
                  <div className="font-semibold text-ink">{p.name}</div>
                  <div className="mt-1 text-sm text-muted">
                    {p.classCount} class{p.classCount === 1 ? "" : "es"} · {p.classDurationMinutes} min · valid {p.validityDays} days
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-xl font-bold text-ink">{inr(p.finalMinor)}</span>
                    {p.discountMinor > 0 ? <span className="text-sm text-muted line-through">{inr(p.originalMinor)}</span> : null}
                  </div>
                  <div className="text-xs text-muted">{inr(p.perClassMinor)} per class{p.discountMinor > 0 ? ` · you save ${inr(p.discountMinor)}` : ""}</div>
                </button>
              ))}
          </div>
        </div>
      ))}
      {plan ? <PlanCheckout studentId={data.student.id} plan={plan} title={plan.name} busy={busy} onPay={(promo) => onPay(plan.id, promo)} inline /> : null}
    </section>
  );
}

function PlanCheckout({
  studentId,
  plan,
  title,
  note,
  busy,
  onPay,
  onClose,
  inline,
}: {
  studentId: string;
  plan: Plan;
  title: string;
  note?: string;
  busy: boolean;
  onPay: (promo: string | null) => void;
  onClose?: () => void;
  inline?: boolean;
}) {
  const [promo, setPromo] = useState("");
  const [quote, setQuote] = useState<{ discountMinor: number; finalMinor: number; promoApplied: boolean } | null>(null);
  const [checking, setChecking] = useState(false);
  const shown = quote ?? { discountMinor: plan.discountMinor, finalMinor: plan.finalMinor, promoApplied: false };

  async function applyPromo() {
    setChecking(true);
    try {
      const r = await fetchJson<{ quote: { discountMinor: number; finalMinor: number; promoApplied: boolean; promoRejectedReason?: string } }>("/api/billing/quote", {
        method: "POST",
        body: JSON.stringify({ studentId, planId: plan.id, promoCode: promo.trim() }),
      });
      setQuote(r.quote);
      if (r.quote.promoApplied) toast.success("Promo code applied");
      else toast.message(r.quote.promoRejectedReason === "CYCLE_DISCOUNT_BETTER" ? "Your plan discount is already better than this code." : "Code not applied.");
    } catch (error) {
      toastError(error, "That code didn't work.");
      setQuote(null);
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className={cn("rounded-2xl border border-border bg-white p-5", inline && "mt-5 border-lime/30 bg-surface")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-ink">{title}</h2>
        {onClose ? <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink">Close</button> : null}
      </div>
      {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Price</dt><dd>{inr(plan.originalMinor)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd>{shown.discountMinor > 0 ? `− ${inr(shown.discountMinor)}` : "—"}</dd></div>
        <div className="flex justify-between border-t border-border pt-1 text-base font-semibold text-ink"><dt>You pay</dt><dd>{inr(shown.finalMinor)}</dd></div>
      </dl>
      <div className="mt-3 flex gap-2">
        <input
          value={promo}
          onChange={(e) => setPromo(e.target.value.toUpperCase())}
          placeholder="Promo code (optional)"
          className="h-10 min-w-0 flex-1 rounded-full border border-border bg-white px-4 text-sm"
          maxLength={30}
          aria-label="Promo code"
        />
        <Button size="sm" variant="secondary-outline" onClick={applyPromo} disabled={!promo.trim() || checking}>
          Apply
        </Button>
      </div>
      <Button className="mt-4 w-full" variant="primary-lime" size="lg" disabled={busy} onClick={() => onPay(shown.promoApplied ? promo.trim() : null)}>
        {busy ? "Opening secure payment…" : `Pay ${inr(shown.finalMinor)}`}
      </Button>
      <p className="mt-2 text-center text-xs text-muted-2">UPI, cards and netbanking via Razorpay. Validity {plan.validityDays} days from payment.</p>
    </section>
  );
}
