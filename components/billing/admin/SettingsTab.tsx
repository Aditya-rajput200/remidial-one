"use client";

import { useEffect, useState } from "react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import type { BillingPolicy, BillingProfile } from "@/lib/billing/policy";
import { bpsToPct, Card, Field, inputCls, pctToBps, Toggle } from "@/components/billing/admin/ui";
import { toast, toastError } from "@/lib/toast";

const list = (v: number[]) => v.join(", ");
const parseList = (s: string) => s.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0);

export function SettingsTab() {
  const { data, refresh } = useApi<{ policy: BillingPolicy; profile: BillingProfile }>("/api/admin/billing/settings");
  const [policy, setPolicy] = useState<BillingPolicy | null>(null);
  const [profile, setProfile] = useState<BillingProfile | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data && !policy) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- seed the editable copy once loaded
      setPolicy(data.policy);
      setProfile(data.profile);
    }
  }, [data, policy]);

  if (!policy || !profile) return <SkeletonTable rows={5} cols={3} />;
  const r = policy.reminders;
  const setR = (patch: Partial<BillingPolicy["reminders"]>) => setPolicy({ ...policy, reminders: { ...r, ...patch } });

  async function save() {
    setBusy(true);
    try {
      await fetchJson("/api/admin/billing/settings", { method: "PUT", body: JSON.stringify({ policy, profile }) });
      toast.success("Billing settings saved");
      setPolicy(null);
      await refresh();
    } catch (e) {
      toastError(e, "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title="Default discounts by plan type">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(["SINGLE_CLASS", "WEEKLY", "MONTHLY", "PREPAID"] as const).map((c) => (
            <Field key={c} label={{ SINGLE_CLASS: "Single class %", WEEKLY: "Weekly %", MONTHLY: "Monthly %", PREPAID: "Class package %" }[c]}>
              <input
                className={inputCls}
                defaultValue={bpsToPct(policy.cycleDiscountBps[c])}
                onBlur={(e) => setPolicy({ ...policy, cycleDiscountBps: { ...policy.cycleDiscountBps, [c]: pctToBps(e.target.value) || 0 } })}
                inputMode="decimal"
              />
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-2">Applies to future purchases only. A plan can override its own discount.</p>
      </Card>

      <Card title="Classes & margins">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Field label="Student no-show">
            <select className={inputCls} value={policy.noShowPolicy} onChange={(e) => setPolicy({ ...policy, noShowPolicy: e.target.value as BillingPolicy["noShowPolicy"] })}>
              <option value="DEDUCT">Uses up a class credit</option>
              <option value="NO_DEDUCT">Does not use a credit</option>
            </select>
          </Field>
          <Field label="Minimum platform margin %" hint="Discount previews warn below this"><input className={inputCls} defaultValue={bpsToPct(policy.minPlatformMarginBps)} onBlur={(e) => setPolicy({ ...policy, minPlatformMarginBps: pctToBps(e.target.value) || 0 })} /></Field>
          <Field label="Estimated gateway fee %" hint="For previews only"><input className={inputCls} defaultValue={bpsToPct(policy.estimatedGatewayFeeBps)} onBlur={(e) => setPolicy({ ...policy, estimatedGatewayFeeBps: pctToBps(e.target.value) || 0 })} /></Field>
        </div>
        {policy.noShowPolicy === "DEDUCT" ? (
          <div className="mt-3"><Toggle checked={policy.noShowTeacherPaid} onChange={(v) => setPolicy({ ...policy, noShowTeacherPaid: v })} label="Teacher is paid for a no-show that uses a credit" /></div>
        ) : null}
      </Card>

      <Card title="Fee reminders (Asia/Kolkata)">
        <div className="flex flex-wrap gap-5">
          <Toggle checked={r.email} onChange={(v) => setR({ email: v })} label="Email" />
          <Toggle checked={r.inApp} onChange={(v) => setR({ inApp: v })} label="In-app" />
          <span className="text-sm text-muted-2">WhatsApp — not available until a provider is connected and consent is collected</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          <Field label="Low-credit levels" hint="e.g. 5, 2, 1, 0"><input className={inputCls} defaultValue={list(r.lowCreditThresholds)} onBlur={(e) => setR({ lowCreditThresholds: parseList(e.target.value) })} /></Field>
          <Field label="Weekly: days before" hint="0 = on the due date"><input className={inputCls} defaultValue={list(r.renewalDaysBefore.WEEKLY)} onBlur={(e) => setR({ renewalDaysBefore: { ...r.renewalDaysBefore, WEEKLY: parseList(e.target.value) } })} /></Field>
          <Field label="Monthly: days before"><input className={inputCls} defaultValue={list(r.renewalDaysBefore.MONTHLY)} onBlur={(e) => setR({ renewalDaysBefore: { ...r.renewalDaysBefore, MONTHLY: parseList(e.target.value) } })} /></Field>
          <Field label="Payment request: days before"><input className={inputCls} defaultValue={list(r.dueDaysBefore)} onBlur={(e) => setR({ dueDaysBefore: parseList(e.target.value) })} /></Field>
          <Field label="Overdue: every N days"><input className={inputCls} defaultValue={String(r.overdueEveryDays)} onBlur={(e) => setR({ overdueEveryDays: Number(e.target.value) || 3 })} /></Field>
          <Field label="Max overdue reminders"><input className={inputCls} defaultValue={String(r.maxOverdueReminders)} onBlur={(e) => setR({ maxOverdueReminders: Number(e.target.value) || 0 })} /></Field>
        </div>
      </Card>

      <Card title="Invoice details">
        <p className="mb-3 text-xs text-muted">Printed on every invoice. Leave tax at 0 unless you are registered — the app never invents GST details.</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Business name"><input className={inputCls} value={profile.legalName} onChange={(e) => setProfile({ ...profile, legalName: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></Field>
          <Field label="Address" className="md:col-span-2"><input className={inputCls} value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></Field>
          <Field label="Phone"><input className={inputCls} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></Field>
          <Field label="GSTIN (if registered)"><input className={inputCls} value={profile.taxId} onChange={(e) => setProfile({ ...profile, taxId: e.target.value })} /></Field>
          <Field label="Tax label"><input className={inputCls} value={profile.taxLabel} onChange={(e) => setProfile({ ...profile, taxLabel: e.target.value })} placeholder="GST" /></Field>
          <Field label="Tax rate %"><input className={inputCls} defaultValue={bpsToPct(profile.taxRateBps)} onBlur={(e) => setProfile({ ...profile, taxRateBps: pctToBps(e.target.value) || 0 })} /></Field>
          <Field label="Footer note" className="md:col-span-2"><input className={inputCls} value={profile.invoiceFooter} onChange={(e) => setProfile({ ...profile, invoiceFooter: e.target.value })} /></Field>
        </div>
        <div className="mt-3"><Toggle checked={profile.pricesIncludeTax} onChange={(v) => setProfile({ ...profile, pricesIncludeTax: v })} label="Plan prices already include tax" /></div>
      </Card>

      <div><Button size="md" variant="primary-black" disabled={busy} onClick={save}>Save settings</Button></div>
    </div>
  );
}
