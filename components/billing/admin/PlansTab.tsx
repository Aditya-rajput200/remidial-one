"use client";

import { useEffect, useState } from "react";
import { History, Plus } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { CYCLE_TEXT, inr, shortDate } from "@/components/billing/format";
import { bpsToPct, Card, Field, inputCls, pctToBps, Td, Th, Toggle } from "@/components/billing/admin/ui";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";

type Plan = {
  id: string;
  name: string;
  description: string | null;
  billingCycle: string;
  classCount: number | null;
  priceMinor: number;
  validityDays: number;
  discountBps: number | null;
  gradeFrom: number | null;
  gradeTo: number | null;
  classDurationMinutes: number;
  selfServe: boolean;
  isActive: boolean;
  sortOrder: number;
  subjects: { id: string; name: string }[];
  _count: { studentPackages: number; revisions: number };
};

type Form = {
  name: string;
  description: string;
  billingCycle: string;
  classCount: string;
  price: string;
  validityDays: string;
  discountPct: string;
  gradeFrom: string;
  gradeTo: string;
  classDurationMinutes: string;
  selfServe: boolean;
  isActive: boolean;
  reason: string;
};

const EMPTY: Form = { name: "", description: "", billingCycle: "PREPAID", classCount: "10", price: "", validityDays: "60", discountPct: "", gradeFrom: "", gradeTo: "", classDurationMinutes: "60", selfServe: true, isActive: true, reason: "" };
const DEFAULT_VALIDITY: Record<string, string> = { SINGLE_CLASS: "30", WEEKLY: "7", MONTHLY: "30", PREPAID: "60" };

function toForm(p: Plan): Form {
  return {
    name: p.name,
    description: p.description ?? "",
    billingCycle: p.billingCycle,
    classCount: String(p.classCount ?? ""),
    price: String(p.priceMinor / 100),
    validityDays: String(p.validityDays),
    discountPct: bpsToPct(p.discountBps),
    gradeFrom: p.gradeFrom ? String(p.gradeFrom) : "",
    gradeTo: p.gradeTo ? String(p.gradeTo) : "",
    classDurationMinutes: String(p.classDurationMinutes),
    selfServe: p.selfServe,
    isActive: p.isActive,
    reason: "",
  };
}

export function PlansTab({ canEdit }: { canEdit: boolean }) {
  const { data, error, refresh } = useApi<{ plans: Plan[] }>("/api/admin/billing/plans");
  const [editing, setEditing] = useState<Plan | "new" | null>(null);
  const [history, setHistory] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Prices are snapshotted when a family buys, so editing a plan never changes what anyone already paid. Every pricing change is kept as a dated revision. Leave the
        discount blank to use the plan type&apos;s default (single 0%, weekly 2%, monthly 5% — change these in Settings).
      </p>
      {canEdit ? (
        <div>
          <Button size="sm" variant="primary-black" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New fee plan
          </Button>
        </div>
      ) : null}
      {editing ? <PlanForm plan={editing === "new" ? null : editing} onDone={async () => { setEditing(null); await refresh(); }} /> : null}
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {!data ? (
        <SkeletonTable rows={4} cols={6} />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr>
                  <Th>Plan</Th>
                  <Th>Type</Th>
                  <Th>Classes</Th>
                  <Th right>Price</Th>
                  <Th>Discount</Th>
                  <Th>Classes for</Th>
                  <Th>Parents can buy</Th>
                  <Th>Sold</Th>
                  <Th> </Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.plans.map((p) => (
                  <tr key={p.id} className={cn(!p.isActive && "opacity-50")}>
                    <Td>
                      <div className="font-medium text-ink">{p.name}</div>
                      <div className="text-xs text-muted">{p.classDurationMinutes} min · valid {p.validityDays} days{p.isActive ? "" : " · retired"}</div>
                    </Td>
                    <Td>{CYCLE_TEXT[p.billingCycle]}</Td>
                    <Td>{p.classCount ?? "—"}</Td>
                    <Td right className="font-semibold">{inr(p.priceMinor)}</Td>
                    <Td>{p.discountBps == null ? "default" : `${p.discountBps / 100}%`}</Td>
                    <Td>{p.gradeFrom || p.gradeTo ? `Class ${p.gradeFrom ?? 1}–${p.gradeTo ?? 12}` : "Any"}</Td>
                    <Td>{p.selfServe ? "Yes" : "Counsellor only"}</Td>
                    <Td>{p._count.studentPackages}</Td>
                    <Td right>
                      <span className="flex justify-end gap-2">
                        <button type="button" className="text-muted hover:text-ink" onClick={() => setHistory(history === p.id ? null : p.id)} title="Price history">
                          <History className="h-4 w-4" />
                        </button>
                        {canEdit ? <button type="button" className="font-medium text-ink underline" onClick={() => setEditing(p)}>Edit</button> : null}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.plans.length === 0 ? <p className="py-6 text-center text-sm text-muted-2">No fee plans yet.</p> : null}
          </div>
        </Card>
      )}
      {history ? <Revisions planId={history} /> : null}
    </div>
  );
}

function Revisions({ planId }: { planId: string }) {
  const { data } = useApi<{ revisions: { id: string; version: number; snapshot: { priceMinor: number; discountBps: number | null; classCount: number | null; billingCycle: string; validityDays: number }; effectiveFrom: string; reason: string | null }[] }>(`/api/admin/billing/plans/${planId}`);
  return (
    <Card title="Price history">
      {!data ? null : data.revisions.length === 0 ? (
        <p className="text-sm text-muted-2">No revisions recorded yet (the plan predates price history; the next edit or purchase records one).</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {data.revisions.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>v{r.version} · from {shortDate(r.effectiveFrom)} · {r.reason ?? ""}</span>
              <span className="text-muted">{inr(r.snapshot.priceMinor)} · {r.snapshot.classCount} classes · {CYCLE_TEXT[r.snapshot.billingCycle]} · {r.snapshot.discountBps == null ? "default discount" : `${r.snapshot.discountBps / 100}%`}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type Preview = {
  quote: { discountMinor: number; finalMinor: number };
  estimate: { teacherPayoutMinor: number; platformCommissionMinor: number; gatewayFeeMinor: number; platformContributionMinor: number; contributionMarginBps: number; targetMarginBps: number; meetsTarget: boolean };
};

function PlanForm({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const [f, setF] = useState<Form>(plan ? toForm(plan) : EMPTY);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const defaults: Record<string, number> = { SINGLE_CLASS: 0, WEEKLY: 200, MONTHLY: 500, PREPAID: 0 };
  const discountBps = f.discountPct.trim() === "" ? defaults[f.billingCycle] : pctToBps(f.discountPct);

  useEffect(() => {
    if (!f.price || Number.isNaN(discountBps)) return;
    const t = setTimeout(async () => {
      try {
        setPreview(await fetchJson<Preview>("/api/admin/billing/plans/preview", { method: "POST", body: JSON.stringify({ price: f.price, discountBps }) }));
      } catch {
        setPreview(null);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [f.price, discountBps]);

  async function save() {
    setBusy(true);
    try {
      const body = {
        name: f.name.trim(),
        description: f.description.trim() || null,
        billingCycle: f.billingCycle,
        classCount: Number(f.classCount),
        price: f.price,
        validityDays: Number(f.validityDays),
        discountBps: f.discountPct.trim() === "" ? null : pctToBps(f.discountPct),
        gradeFrom: f.gradeFrom ? Number(f.gradeFrom) : null,
        gradeTo: f.gradeTo ? Number(f.gradeTo) : null,
        classDurationMinutes: Number(f.classDurationMinutes),
        selfServe: f.selfServe,
        isActive: f.isActive,
        ...(plan ? { reason: f.reason.trim() || undefined } : {}),
      };
      if (plan) await fetchJson(`/api/admin/billing/plans/${plan.id}`, { method: "PATCH", body: JSON.stringify(body) });
      else await fetchJson("/api/admin/billing/plans", { method: "POST", body: JSON.stringify(body) });
      toast.success(plan ? "Plan updated — existing families keep their price" : "Plan created");
      onDone();
    } catch (error) {
      toastError(error, "Could not save the plan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={plan ? `Edit ${plan.name}` : "New fee plan"} actions={<button type="button" className="text-sm text-muted" onClick={onDone}>Cancel</button>}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Name" className="col-span-2"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Class 9–10 · 20 classes" /></Field>
        <Field label="Plan type">
          <select
            className={inputCls}
            value={f.billingCycle}
            onChange={(e) => setF((x) => ({ ...x, billingCycle: e.target.value, validityDays: DEFAULT_VALIDITY[e.target.value], classCount: e.target.value === "SINGLE_CLASS" ? "1" : x.classCount }))}
          >
            {Object.entries(CYCLE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Classes included"><input className={inputCls} value={f.classCount} onChange={(e) => set("classCount", e.target.value)} disabled={f.billingCycle === "SINGLE_CLASS"} inputMode="numeric" /></Field>
        <Field label="Price before discount (₹)"><input className={inputCls} value={f.price} onChange={(e) => set("price", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Discount %" hint={`Blank = default (${defaults[f.billingCycle] / 100}%)`}><input className={inputCls} value={f.discountPct} onChange={(e) => set("discountPct", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Valid for (days)"><input className={inputCls} value={f.validityDays} onChange={(e) => set("validityDays", e.target.value)} inputMode="numeric" /></Field>
        <Field label="Class length (min)"><input className={inputCls} value={f.classDurationMinutes} onChange={(e) => set("classDurationMinutes", e.target.value)} inputMode="numeric" /></Field>
        <Field label="From class"><input className={inputCls} value={f.gradeFrom} onChange={(e) => set("gradeFrom", e.target.value)} placeholder="Any" inputMode="numeric" /></Field>
        <Field label="To class"><input className={inputCls} value={f.gradeTo} onChange={(e) => set("gradeTo", e.target.value)} placeholder="Any" inputMode="numeric" /></Field>
        <Field label="Description" className="col-span-2"><input className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        {plan ? <Field label="Reason for change" className="col-span-2" hint="Saved with the price revision"><input className={inputCls} value={f.reason} onChange={(e) => set("reason", e.target.value)} /></Field> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-5">
        <Toggle checked={f.selfServe} onChange={(v) => set("selfServe", v)} label="Parents can buy this from their dashboard" />
        <Toggle checked={f.isActive} onChange={(v) => set("isActive", v)} label="Active" />
      </div>

      {preview ? (
        <div className={cn("mt-4 rounded-xl p-4 text-sm", preview.estimate.meetsTarget ? "bg-success-soft" : "bg-warning-soft")}>
          <div className="font-semibold text-ink">
            Profitability estimate — parent pays {inr(preview.quote.finalMinor)}
            {preview.quote.discountMinor ? ` (saves ${inr(preview.quote.discountMinor)})` : ""}
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1 text-muted md:grid-cols-4">
            <span>Teacher (70%): {inr(preview.estimate.teacherPayoutMinor)}</span>
            <span>Platform (30%): {inr(preview.estimate.platformCommissionMinor)}</span>
            <span>Est. gateway: {inr(preview.estimate.gatewayFeeMinor)}</span>
            <span>Contribution: {inr(preview.estimate.platformContributionMinor)} ({(preview.estimate.contributionMarginBps / 100).toFixed(1)}%)</span>
          </div>
          <div className={cn("mt-1 font-medium", preview.estimate.meetsTarget ? "text-success" : "text-warning")}>
            {preview.estimate.meetsTarget ? "Meets" : "Below"} the {(preview.estimate.targetMarginBps / 100).toFixed(0)}% minimum margin target. The teacher&apos;s share is never reduced to compensate for a discount.
          </div>
        </div>
      ) : null}

      <Button className="mt-4" size="sm" variant="primary-black" disabled={busy || !f.name.trim() || !f.price} onClick={save}>
        {plan ? "Save changes" : "Create plan"}
      </Button>
    </Card>
  );
}
