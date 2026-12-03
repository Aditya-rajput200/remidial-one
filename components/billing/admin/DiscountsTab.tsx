"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { CYCLE_TEXT, inr, shortDate } from "@/components/billing/format";
import { bpsToPct, Card, Field, inputCls, pctToBps, Td, Th, Toggle } from "@/components/billing/admin/ui";
import { toast, toastError } from "@/lib/toast";

type Rule = {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  percentBps: number | null;
  flatMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  cycles: string[];
  packageIds: string[];
  validFrom: string | null;
  validUntil: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  stackable: boolean;
  isActive: boolean;
};

const blank = { code: "", name: "", percent: "", flat: "", maxDiscount: "", minOrder: "", cycles: [] as string[], validFrom: "", validUntil: "", maxRedemptions: "", stackable: false, isActive: true };

export function DiscountsTab() {
  const { data, error, refresh } = useApi<{ rules: Rule[] }>("/api/admin/billing/discounts");
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Promo codes and special discounts on top of the plan-type defaults. A non-combinable code replaces the plan discount only when it saves the parent more. Check the
        profitability preview on the plan before launching a deep discount.
      </p>
      <div>
        <Button size="sm" variant="primary-black" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> New promo code
        </Button>
      </div>
      {editing ? <RuleForm rule={editing === "new" ? null : editing} onDone={async () => { setEditing(null); await refresh(); }} /> : null}
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {!data ? (
        <SkeletonTable rows={3} cols={6} />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr><Th>Code</Th><Th>Discount</Th><Th>Applies to</Th><Th>Valid</Th><Th>Used</Th><Th>Combines</Th><Th> </Th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.rules.map((r) => (
                  <tr key={r.id} className={r.isActive ? "" : "opacity-50"}>
                    <Td><div className="font-mono font-semibold">{r.code ?? "—"}</div><div className="text-xs text-muted">{r.name}</div></Td>
                    <Td>
                      {r.percentBps ? `${r.percentBps / 100}%` : ""}
                      {r.percentBps && r.flatMinor ? " + " : ""}
                      {r.flatMinor ? inr(r.flatMinor) : ""}
                      {r.maxDiscountMinor ? <div className="text-xs text-muted">max {inr(r.maxDiscountMinor)}</div> : null}
                    </Td>
                    <Td>{r.cycles.length ? r.cycles.map((c) => CYCLE_TEXT[c]).join(", ") : "All plans"}{r.minOrderMinor ? <div className="text-xs text-muted">min {inr(r.minOrderMinor)}</div> : null}</Td>
                    <Td className="text-muted">{r.validFrom || r.validUntil ? `${shortDate(r.validFrom)} – ${shortDate(r.validUntil)}` : "Always"}</Td>
                    <Td>{r.redemptionCount}{r.maxRedemptions ? ` / ${r.maxRedemptions}` : ""}</Td>
                    <Td>{r.stackable ? "Yes" : "No"}</Td>
                    <Td right><button type="button" className="font-medium underline" onClick={() => setEditing(r)}>Edit</button></Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rules.length === 0 ? <p className="py-6 text-center text-sm text-muted-2">No promo codes.</p> : null}
          </div>
        </Card>
      )}
    </div>
  );
}

function RuleForm({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const [f, setF] = useState(
    rule
      ? {
          code: rule.code ?? "",
          name: rule.name,
          percent: bpsToPct(rule.percentBps),
          flat: rule.flatMinor != null ? String(rule.flatMinor / 100) : "",
          maxDiscount: rule.maxDiscountMinor != null ? String(rule.maxDiscountMinor / 100) : "",
          minOrder: rule.minOrderMinor != null ? String(rule.minOrderMinor / 100) : "",
          cycles: rule.cycles,
          validFrom: rule.validFrom?.slice(0, 10) ?? "",
          validUntil: rule.validUntil?.slice(0, 10) ?? "",
          maxRedemptions: rule.maxRedemptions != null ? String(rule.maxRedemptions) : "",
          stackable: rule.stackable,
          isActive: rule.isActive,
        }
      : blank,
  );
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    try {
      const body = {
        code: f.code.trim() || null,
        name: f.name.trim(),
        percentBps: f.percent.trim() ? pctToBps(f.percent) : null,
        flat: f.flat.trim() || null,
        maxDiscount: f.maxDiscount.trim() || null,
        minOrder: f.minOrder.trim() || null,
        cycles: f.cycles,
        packageIds: rule?.packageIds ?? [],
        validFrom: f.validFrom ? `${f.validFrom}T00:00:00+05:30` : null,
        validUntil: f.validUntil ? `${f.validUntil}T23:59:59+05:30` : null,
        maxRedemptions: f.maxRedemptions.trim() ? Number(f.maxRedemptions) : null,
        stackable: f.stackable,
        isActive: f.isActive,
      };
      await fetchJson(rule ? `/api/admin/billing/discounts/${rule.id}` : "/api/admin/billing/discounts", { method: rule ? "PUT" : "POST", body: JSON.stringify(body) });
      toast.success("Saved");
      onDone();
    } catch (error) {
      toastError(error, "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={rule ? `Edit ${rule.code ?? rule.name}` : "New promo code"} actions={<button type="button" className="text-sm text-muted" onClick={onDone}>Cancel</button>}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Code"><input className={inputCls} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="DIWALI10" /></Field>
        <Field label="Name" className="col-span-1 md:col-span-3"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Percent off"><input className={inputCls} value={f.percent} onChange={(e) => set("percent", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Flat ₹ off"><input className={inputCls} value={f.flat} onChange={(e) => set("flat", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Max discount ₹"><input className={inputCls} value={f.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Min order ₹"><input className={inputCls} value={f.minOrder} onChange={(e) => set("minOrder", e.target.value)} inputMode="decimal" /></Field>
        <Field label="Valid from"><input type="date" className={inputCls} value={f.validFrom} onChange={(e) => set("validFrom", e.target.value)} /></Field>
        <Field label="Valid until"><input type="date" className={inputCls} value={f.validUntil} onChange={(e) => set("validUntil", e.target.value)} /></Field>
        <Field label="Max uses"><input className={inputCls} value={f.maxRedemptions} onChange={(e) => set("maxRedemptions", e.target.value)} inputMode="numeric" /></Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        {Object.entries(CYCLE_TEXT).map(([k, v]) => (
          <Toggle key={k} checked={f.cycles.includes(k)} onChange={(on) => set("cycles", on ? [...f.cycles, k] : f.cycles.filter((c) => c !== k))} label={v} />
        ))}
        <span className="text-xs text-muted-2">(none ticked = all plan types)</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-5">
        <Toggle checked={f.stackable} onChange={(v) => set("stackable", v)} label="Combine with plan discount" />
        <Toggle checked={f.isActive} onChange={(v) => set("isActive", v)} label="Active" />
      </div>
      <Button className="mt-4" size="sm" variant="primary-black" disabled={busy || !f.name.trim() || (!f.percent.trim() && !f.flat.trim())} onClick={save}>Save</Button>
    </Card>
  );
}
