"use client";

import { useState } from "react";
import { History, Save, Target } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { fetchWithToast } from "@/lib/toast";
import { monthKeyOf, monthLabel, shiftMonthKey } from "@/lib/finance/periods";
import type { FinancePolicy } from "@/lib/finance/policy";
import type { listCategories } from "@/lib/finance/expenses";
import { Badge, DataTable, ErrorCard, Field, fmtDate, MoneyInput, PageSkeleton, Panel, PrimaryButton, SelectInput, TextInput } from "@/components/admin/finance/ui";

type Policy = FinancePolicy & { saved: boolean; updatedAt: string | null };
type Category = Awaited<ReturnType<typeof listCategories>>[number];
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const GROUPS = [
  { value: "MARKETING", label: "Marketing" },
  { value: "HOSTING_SOFTWARE", label: "Hosting & software" },
  { value: "OPERATIONS", label: "Operations" },
  { value: "SALES", label: "Sales" },
  { value: "COUNSELLING", label: "Counselling" },
  { value: "OTHER", label: "Other" },
];

function TargetPanel({ policy, manage }: { policy: Policy; manage: boolean }) {
  const [pct, setPct] = useState("");
  const [from, setFrom] = useState(monthKeyOf(new Date()));
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const current = [...policy.profitTargets].filter((t) => t.effectiveFrom <= monthKeyOf(new Date())).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0] ?? policy.profitTargets[0];
  const save = async () => {
    setBusy(true);
    const res = await fetchWithToast("/api/admin/finance/settings", json("PATCH", { target: { pct: Number(pct), effectiveFrom: from, note: note || null }, reason }), {
      error: "Couldn't change the target",
      success: `Target set to ${pct}% from ${monthLabel(from)}. Earlier months keep their target.`,
    });
    setBusy(false);
    if (res) {
      setPct("");
      setNote("");
      setReason("");
      invalidateApi("/api/admin/finance");
    }
  };
  const valid = pct !== "" && Number(pct) >= 0 && Number(pct) <= 100 && /^\d+(\.\d{1,2})?$/.test(pct) && reason.trim().length >= 5;
  return (
    <Panel title={<span className="inline-flex items-center gap-2"><Target className="h-4 w-4 text-lime-deep" aria-hidden /> Profit target</span>} description="Operating profit as a % of eligible collections (net of refunds and tax). Changes apply from a month onward and never rewrite past months.">
      <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{current.bps / 100}%</p>
      <p className="mt-1 text-sm text-muted">In force since {monthLabel(current.effectiveFrom)}{current.note ? ` · ${current.note}` : ""}</p>
      {manage ? (
        <div className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Field label="New target %"><TextInput inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="e.g. 18" /></Field>
          <Field label="Effective from"><TextInput type="month" min={shiftMonthKey(monthKeyOf(new Date()), -12)} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Note (optional)" className="sm:col-span-2"><TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
          <Field label="Reason for the change" hint="Required — kept in the audit log" className="sm:col-span-2"><TextInput value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
          <div className="sm:col-span-2"><PrimaryButton busy={busy} disabled={!valid} onClick={save}><Save className="h-4 w-4" aria-hidden /> Set target</PrimaryButton></div>
        </div>
      ) : null}
      <div className="mt-5 border-t border-border pt-4">
        <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-2"><History className="h-3.5 w-3.5" aria-hidden /> Target history</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {[...policy.profitTargets].reverse().map((t) => (
            <li key={t.effectiveFrom} className="flex items-baseline justify-between gap-3">
              <span className="text-ink">{t.bps / 100}% <span className="text-muted">from {monthLabel(t.effectiveFrom)}</span></span>
              <span className="text-xs text-muted-2">{t.setAt ? fmtDate(t.setAt) : "default"}</span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

function PolicyPanel({ policy, manage }: { policy: Policy; manage: boolean }) {
  const [form, setForm] = useState({
    demoFeeTreatment: policy.demoFeeTreatment,
    expenseTaxTreatment: policy.expenseTaxTreatment,
    payrollProration: policy.payrollProration,
    salaryCommitmentLimitMinor: policy.salaryCommitmentLimitMinor,
    attributionWindowDays: policy.attributionWindowDays,
    lowCreditThreshold: policy.lowCreditThreshold,
    expiryWarningDays: policy.expiryWarningDays,
    referenceTeacherShareBps: policy.referenceTeacherShareBps,
  });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const save = async () => {
    setBusy(true);
    const res = await fetchWithToast("/api/admin/finance/settings", json("PATCH", { changes: form, reason }), { error: "Couldn't save the settings", success: "Finance settings saved" });
    setBusy(false);
    if (res) {
      setReason("");
      invalidateApi("/api/admin/finance");
    }
  };
  const d = !manage;
  return (
    <Panel title="Accounting rules" description={`Rules the brief left open are configurable here instead of being guessed.${policy.updatedAt ? ` Last changed ${fmtDate(policy.updatedAt)}.` : " Using defaults."}`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Paid demo fees" hint="Demo fees have no teacher share.">
          <SelectInput disabled={d} value={form.demoFeeTreatment} onChange={(e) => up({ demoFeeTreatment: e.target.value as Policy["demoFeeTreatment"] })} options={[{ value: "PLATFORM", label: "Count as platform revenue" }, { value: "EXCLUDE", label: "Collections only (not revenue)" }]} />
        </Field>
        <Field label="GST on expenses">
          <SelectInput disabled={d} value={form.expenseTaxTreatment} onChange={(e) => up({ expenseTaxTreatment: e.target.value as Policy["expenseTaxTreatment"] })} options={[{ value: "COST", label: "Part of the cost" }, { value: "EXCLUDE", label: "Input credit (left out)" }]} />
        </Field>
        <Field label="Mid-month joiners / leavers">
          <SelectInput disabled={d} value={form.payrollProration} onChange={(e) => up({ payrollProration: e.target.value as Policy["payrollProration"] })} options={[{ value: "CALENDAR_DAYS", label: "Prorate by calendar days" }, { value: "NONE", label: "Full month" }]} />
        </Field>
        <Field label="Salary commitment alert above" hint="Leave empty to switch off."><MoneyInput disabled={d} value={form.salaryCommitmentLimitMinor} onChange={(v) => up({ salaryCommitmentLimitMinor: v })} /></Field>
        <Field label="Default attribution window (days)"><TextInput disabled={d} type="number" min={1} max={730} value={form.attributionWindowDays} onChange={(e) => up({ attributionWindowDays: Math.max(1, Number(e.target.value) || 1) })} /></Field>
        <Field label="Reference teacher share % (forecasts only)" hint="Real splits always come from each class's snapshotted rate."><TextInput disabled={d} type="number" min={0} max={100} step="0.01" value={form.referenceTeacherShareBps / 100} onChange={(e) => up({ referenceTeacherShareBps: Math.round(Number(e.target.value || 0) * 100) })} /></Field>
        <Field label="“Almost out of credits” at or below"><TextInput disabled={d} type="number" min={0} max={50} value={form.lowCreditThreshold} onChange={(e) => up({ lowCreditThreshold: Math.max(0, Number(e.target.value) || 0) })} /></Field>
        <Field label="“Expiring soon” within (days)"><TextInput disabled={d} type="number" min={1} max={90} value={form.expiryWarningDays} onChange={(e) => up({ expiryWarningDays: Math.max(1, Number(e.target.value) || 1) })} /></Field>
        {manage ? (
          <>
            <Field label="Reason for the change" hint="Required — kept in the audit log" className="sm:col-span-2"><TextInput value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
            <div className="sm:col-span-2"><PrimaryButton busy={busy} disabled={reason.trim().length < 5} onClick={save}><Save className="h-4 w-4" aria-hidden /> Save rules</PrimaryButton></div>
          </>
        ) : null}
      </div>
    </Panel>
  );
}

function CategoriesPanel({ manage }: { manage: boolean }) {
  const { data } = useApi<{ categories: Category[] }>("/api/admin/finance/expense-categories");
  const [name, setName] = useState("");
  const [group, setGroup] = useState("OPERATIONS");
  const add = async () => {
    const res = await fetchWithToast("/api/admin/finance/expense-categories", json("POST", { name, budgetGroup: group }), { error: "Couldn't add the category", success: "Category added" });
    if (res) {
      setName("");
      invalidateApi("/api/admin/finance/expense-categories");
    }
  };
  const toggle = async (c: Category) => {
    const res = await fetchWithToast(`/api/admin/finance/expense-categories/${c.id}`, json("PATCH", { name: c.name, budgetGroup: c.budgetGroup, isActive: !c.isActive }), { error: "Couldn't update the category" });
    if (res) invalidateApi("/api/admin/finance/expense-categories");
  };
  return (
    <Panel title="Expense categories" description="Each category rolls up into a budget line. Built-in categories (salaries, gateway, marketing) drive the profit engine and can't change group.">
      {manage ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" className="max-w-xs" />
          <SelectInput className="w-auto" value={group} onChange={(e) => setGroup(e.target.value)} options={GROUPS} />
          <PrimaryButton disabled={name.trim().length < 2} onClick={add}>Add</PrimaryButton>
        </div>
      ) : null}
      <DataTable
        dense
        rows={(data?.categories ?? []) as unknown as Record<string, unknown>[]}
        rowKey={(r) => String(r.id)}
        columns={[
          { key: "name", label: "Category", render: (r) => <span>{r.name as string}{r.systemKey ? <span className="ml-2"><Badge tone="info">built-in</Badge></span> : null}</span> },
          { key: "budgetGroup", label: "Budget line", render: (r) => String(r.budgetGroup).replace("_", " & ").toLowerCase() },
          { key: "expenses", label: "Expenses", unit: "count" },
          { key: "isActive", label: "Status", render: (r) => <Badge tone={r.isActive ? "good" : "neutral"}>{r.isActive ? "Active" : "Inactive"}</Badge> },
          ...(manage ? [{ key: "a", label: "", align: "right" as const, render: (r: Record<string, unknown>) => (r.systemKey ? null : <button type="button" onClick={() => toggle(r as unknown as Category)} className="text-xs font-medium text-muted hover:text-ink hover:underline">{r.isActive ? "Deactivate" : "Activate"}</button>) }] : []),
        ]}
        empty="No categories yet — apply the finance migration seed."
      />
    </Panel>
  );
}

export default function FinanceSettingsPage() {
  const { can } = usePermissions();
  const { data, error, refresh } = useApi<{ policy: Policy; accountingBasis: string }>("/api/admin/finance/settings");
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const manage = can("finance.manage");
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <TargetPanel key={data.policy.profitTargets.length} policy={data.policy} manage={manage} />
        <PolicyPanel key={data.policy.updatedAt ?? "default"} policy={data.policy} manage={manage} />
      </div>
      <CategoriesPanel manage={manage} />
      <Panel title="Accounting basis">
        <p className="text-sm leading-relaxed text-muted">{data.accountingBasis}</p>
      </Panel>
    </div>
  );
}
