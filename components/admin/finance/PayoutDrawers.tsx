"use client";

import { useState } from "react";
import { invalidateApi } from "@/lib/client/apiCache";
import { fetchWithToast } from "@/lib/toast";
import { monthKeyOf, shiftMonthKey } from "@/lib/finance/periods";
import type { listPayouts, teacherList } from "@/lib/finance/teachers";
import { Drawer, Field, fmtValue, GhostButton, MoneyInput, PrimaryButton, Segmented, SelectInput, TextArea, TextInput } from "@/components/admin/finance/ui";

type TeacherRow = NonNullable<Awaited<ReturnType<typeof teacherList>>>["rows"][number];
export type Payout = Awaited<ReturnType<typeof listPayouts>>[number];

export const PAYOUT_NEXT: Record<string, string[]> = {
  PENDING: ["APPROVED", "ON_HOLD"],
  APPROVED: ["PROCESSING", "PAID", "ON_HOLD"],
  PROCESSING: ["PAID", "FAILED"],
  FAILED: ["PROCESSING", "ON_HOLD"],
  ON_HOLD: ["PENDING"],
  PAID: [],
};

export function CreatePayoutDrawer({ open, onClose, teachers }: { open: boolean; onClose: () => void; teachers: TeacherRow[] }) {
  const lastMonth = shiftMonthKey(monthKeyOf(new Date()), -1);
  const owed = teachers.filter((t) => t.pendingPayoutMinor > 0);
  const [mentorId, setMentorId] = useState("");
  const [month, setMonth] = useState(lastMonth);
  const [adjustment, setAdjustment] = useState<number | null>(0);
  const [notes, setNotes] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const res = await fetchWithToast(
      "/api/admin/finance/payouts",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mentorId, periodMonth: month, adjustmentMinor: adjustment ?? 0, notes: notes || null, scheduledFor: scheduledFor || null }) },
      { error: "Couldn't create the payout", success: "Payout created — it settles every unpaid earning up to the month end." },
    );
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance");
      onClose();
    }
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Raise a teacher payout"
      description="Collects every unsettled earning dated before the end of the chosen month. One payout per teacher per month."
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton busy={busy} disabled={!mentorId || !month} onClick={submit}>Create payout</PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Teacher" hint={owed.length ? "Only teachers with unsettled earnings are listed." : "No teacher has unsettled earnings."}>
          <SelectInput value={mentorId} onChange={(e) => setMentorId(e.target.value)} options={[{ value: "", label: "Choose a teacher" }, ...owed.map((t) => ({ value: t.id, label: `${t.name}${t.teacherCode ? ` (${t.teacherCode})` : ""} · ${fmtValue(t.pendingPayoutMinor, "money")} pending` }))]} />
        </Field>
        <Field label="Payout month"><TextInput type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
        <Field label="Manual adjustment (optional)" hint="Positive adds, negative deducts. Needs a note."><MoneyInput allowNegative value={adjustment} onChange={setAdjustment} /></Field>
        <Field label="Note"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} /></Field>
        <Field label="Scheduled payment date (optional)"><TextInput type="date" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} /></Field>
      </div>
    </Drawer>
  );
}

export function PayoutStatusDrawer({ payout, onClose }: { payout: Payout | null; onClose: () => void }) {
  const next = payout ? PAYOUT_NEXT[payout.status] ?? [] : [];
  const [status, setStatus] = useState("");
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("Bank transfer");
  const [failureReason, setFailureReason] = useState("");
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const chosen = status || next[0] || "";
  const submit = async () => {
    if (!payout) return;
    setBusy(true);
    const res = await fetchWithToast(
      `/api/admin/finance/payouts/${payout.id}`,
      { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: chosen, reference: reference || null, method: method || null, failureReason: failureReason || null, paidAt: chosen === "PAID" ? paidAt : null }) },
      { error: "Couldn't update the payout", success: `Payout marked ${chosen.toLowerCase().replace("_", " ")}` },
    );
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance");
      setStatus("");
      onClose();
    }
  };
  return (
    <Drawer
      open={Boolean(payout)}
      onClose={onClose}
      title={payout ? `${payout.number} · ${payout.teacher ?? ""}` : ""}
      description={payout ? `${payout.periodMonth} · ${fmtValue(payout.amountMinor, "money")} · currently ${payout.status.toLowerCase().replace("_", " ")}` : undefined}
      footer={
        next.length ? (
          <>
            <GhostButton onClick={onClose}>Cancel</GhostButton>
            <PrimaryButton busy={busy} disabled={(chosen === "PAID" && !reference.trim()) || (chosen === "FAILED" && !failureReason.trim())} onClick={submit}>
              Mark {chosen.toLowerCase().replace("_", " ")}
            </PrimaryButton>
          </>
        ) : undefined
      }
    >
      {payout ? (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 gap-3 rounded-xl bg-surface p-3 text-sm">
            <div><dt className="text-xs text-muted-2">Accrued</dt><dd className="font-semibold tabular-nums">{fmtValue(payout.accruedMinor, "money")}</dd></div>
            <div><dt className="text-xs text-muted-2">Adjustment</dt><dd className="font-semibold tabular-nums">{fmtValue(payout.adjustmentMinor, "money")}</dd></div>
            <div><dt className="text-xs text-muted-2">Payable</dt><dd className="font-semibold tabular-nums">{fmtValue(payout.amountMinor, "money")}</dd></div>
          </dl>
          {next.length === 0 ? (
            <p className="text-sm text-muted">This payout is paid{payout.reference ? ` (ref ${payout.reference})` : ""}. Paid payouts can&apos;t change; correct mistakes with an adjustment on the next payout.</p>
          ) : (
            <>
              <Field label="Move to">
                <Segmented label="Next status" value={chosen} onChange={setStatus} options={next.map((s) => ({ value: s, label: s.replace("_", " ").toLowerCase() }))} />
              </Field>
              {chosen === "PAID" ? (
                <>
                  <Field label="Transfer reference (UTR)" hint="Required"><TextInput value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} /></Field>
                  <Field label="Method"><TextInput value={method} onChange={(e) => setMethod(e.target.value)} maxLength={60} /></Field>
                  <Field label="Paid on"><TextInput type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></Field>
                </>
              ) : null}
              {chosen === "FAILED" ? <Field label="Why did it fail?" hint="Required"><TextArea value={failureReason} onChange={(e) => setFailureReason(e.target.value)} maxLength={300} /></Field> : null}
            </>
          )}
          {payout.failureReason ? <p className="rounded-xl bg-error-soft px-3 py-2 text-xs text-error">Last failure: {payout.failureReason}</p> : null}
        </div>
      ) : null}
    </Drawer>
  );
}

