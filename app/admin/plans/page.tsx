"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Layers, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useApi, fetchJson, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection } from "@/components/admin/leads/LeadUi";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { classGroupLabel, formatRate, premiumPercent, type AdminPlan, type PlanFee } from "@/lib/plans/shared";

/**
 * Learning plans (Plan A / Plan A+) and their class-wise hourly fees. Seeded
 * from the fee-structure brochure by migration 20261203150000_learning_plans;
 * students see their own class's slice at /student/plans.
 */
export default function AdminPlansPage() {
  const perms = usePermissions();
  const canManage = perms.can("packages.manage");
  const { data, refresh } = useApi<{ plans: AdminPlan[] }>(canManage ? "/api/learning-plans" : null);
  const [editingId, setEditingId] = useState<string | null>(null);

  if (perms.loaded && !canManage) {
    return <EmptyState icon={Layers} title="No access" description="You need the packages permission to manage learning plans." />;
  }

  const plans = data?.plans ?? [];

  async function afterSave() {
    setEditingId(null);
    invalidateApi("/api/student/plans");
    await refresh();
  }

  async function toggleActive(plan: AdminPlan) {
    try {
      await fetchJson(`/api/learning-plans/${plan.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !plan.isActive }) });
      toast.success(plan.isActive ? `${plan.name} hidden from students` : `${plan.name} is live again`);
      await afterSave();
    } catch (error) {
      toastError(error, "Could not update the plan.");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Learning plans & fees"
        description="One-to-one plans and class-wise hourly fees. Students see the plans for their own class under Plans & Fees."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/payments" className="text-sm font-medium text-ink underline">
              Class packs & payments
            </Link>
            <Button size="sm" variant="primary-black" onClick={() => setEditingId("new")}>
              <Plus className="h-4 w-4" aria-hidden /> New plan
            </Button>
          </div>
        }
      />

      {!data ? (
        <SkeletonTable rows={4} cols={3} />
      ) : (
        <>
          <DetailSection title="Class-wise fee structure">
            <FeeMatrix plans={plans.filter((p) => p.isActive)} />
            <p className="mt-3 text-xs text-muted">All fees in INR per hour of one-to-one teaching. Edit a plan below to change its rates.</p>
          </DetailSection>

          {editingId === "new" ? (
            <PlanEditor plans={plans} onCancel={() => setEditingId(null)} onSaved={afterSave} />
          ) : null}

          {plans.length === 0 && editingId !== "new" ? (
            <EmptyState
              icon={Layers}
              title="No plans yet"
              description="Apply the learning-plans migration to load Plan A and Plan A+ from the fee brochure, or create a plan."
            />
          ) : null}

          {plans.map((plan) =>
            editingId === plan.id ? (
              <PlanEditor key={plan.id} plan={plan} plans={plans} onCancel={() => setEditingId(null)} onSaved={afterSave} />
            ) : (
              <PlanCard
                key={plan.id}
                plan={plan}
                plans={plans}
                onEdit={() => setEditingId(plan.id)}
                onToggleActive={() => toggleActive(plan)}
              />
            ),
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function FeeMatrix({ plans }: { plans: AdminPlan[] }) {
  const groups = useMemo(() => {
    const seen = new Map<string, { gradeFrom: number; gradeTo: number; stageLabel: string | null }>();
    for (const p of plans) {
      for (const f of p.fees) {
        const key = `${f.gradeFrom}-${f.gradeTo}`;
        if (!seen.has(key) || (!seen.get(key)!.stageLabel && f.stageLabel)) seen.set(key, f);
      }
    }
    return [...seen.values()].sort((a, b) => a.gradeFrom - b.gradeFrom);
  }, [plans]);

  if (plans.length === 0 || groups.length === 0) return <p className="text-sm text-muted-2">No active plan has fees yet.</p>;
  const byId = new Map(plans.map((p) => [p.id, p]));

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
            <th className="px-3 py-2 font-medium">Class group</th>
            {plans.map((p) => (
              <th key={p.id} className="px-3 py-2 font-medium">
                {p.name} <span className="normal-case tracking-normal">· {p.tagline}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={`${g.gradeFrom}-${g.gradeTo}`} className="border-b border-border last:border-0">
              <td className="px-3 py-2.5">
                <span className="font-medium text-ink">{classGroupLabel(g)}</span>
                {g.stageLabel ? <span className="block text-xs text-muted">{g.stageLabel}</span> : null}
              </td>
              {plans.map((p) => {
                const fee = p.fees.find((f) => f.gradeFrom === g.gradeFrom && f.gradeTo === g.gradeTo);
                const base = p.basePlanId ? byId.get(p.basePlanId)?.fees.find((f) => f.gradeFrom === g.gradeFrom && f.gradeTo === g.gradeTo) : null;
                const pct = fee ? premiumPercent(fee, base ?? null) : null;
                return (
                  <td key={p.id} className="px-3 py-2.5">
                    {fee ? (
                      <>
                        <span className="font-semibold text-ink">{formatRate(fee)}</span>
                        <span className="text-xs text-muted"> /hour</span>
                        {pct ? <span className="ml-2 rounded-full bg-lime-soft px-2 py-0.5 text-xs font-medium text-lime-deep">+{pct}%</span> : null}
                      </>
                    ) : (
                      <span className="text-muted-2">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanCard({
  plan,
  plans,
  onEdit,
  onToggleActive,
}: {
  plan: AdminPlan;
  plans: AdminPlan[];
  onEdit: () => void;
  onToggleActive: () => void;
}) {
  const base = plan.basePlanId ? plans.find((p) => p.id === plan.basePlanId) : null;
  return (
    <section className={cn("rounded-2xl border border-border bg-white p-5 sm:p-6", !plan.isActive && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">{plan.name}</h2>
            <span className="text-sm text-muted">· {plan.tagline}</span>
            {plan.isFeatured ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-lime-soft px-2 py-0.5 text-xs font-medium text-lime-deep">
                <Star className="h-3 w-3" aria-hidden /> Recommended
              </span>
            ) : null}
            {!plan.isActive ? <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-muted">Hidden from students</span> : null}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted">{plan.description}</p>
          {plan.bestFor ? <p className="mt-1 max-w-2xl text-xs text-muted-2">Best for: {plan.bestFor}</p> : null}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary-outline" onClick={onEdit}>
            <Pencil className="h-4 w-4" aria-hidden /> Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={onToggleActive}>
            {plan.isActive ? "Hide" : "Make live"}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-2">
            {base ? `Everything in ${base.name}, plus` : "What's included"}
          </h3>
          <ul className="grid gap-1.5 text-sm text-ink">
            {plan.features.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden /> {f}
              </li>
            ))}
            {plan.features.length === 0 ? <li className="text-muted-2">No features listed.</li> : null}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-2">Hourly fees</h3>
          {plan.fees.length === 0 ? (
            <p className="text-sm text-muted-2">No class groups priced yet.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {plan.fees.map((f) => (
                <li key={f.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span>
                    <span className="text-ink">{classGroupLabel(f)}</span>
                    {f.stageLabel ? <span className="text-xs text-muted"> · {f.stageLabel}</span> : null}
                    {f.note ? <span className="block text-xs text-muted-2">{f.note}</span> : null}
                  </span>
                  <span className="whitespace-nowrap font-medium text-ink">{formatRate(f)} /hr</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

type FeeDraft = { key: string; gradeFrom: string; gradeTo: string; stageLabel: string; rate: string; rateMax: string; note: string };

let draftSeq = 0;
function toDraft(f?: PlanFee): FeeDraft {
  draftSeq += 1;
  return {
    key: f?.id ?? `new-${draftSeq}`,
    gradeFrom: f ? String(f.gradeFrom) : "",
    gradeTo: f ? String(f.gradeTo) : "",
    stageLabel: f?.stageLabel ?? "",
    rate: f ? String(f.rateMinor / 100) : "",
    rateMax: f?.rateMaxMinor ? String(f.rateMaxMinor / 100) : "",
    note: f?.note ?? "",
  };
}

function PlanEditor({
  plan,
  plans,
  onCancel,
  onSaved,
}: {
  plan?: AdminPlan;
  plans: AdminPlan[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    code: plan?.code ?? "",
    name: plan?.name ?? "",
    tagline: plan?.tagline ?? "",
    description: plan?.description ?? "",
    bestFor: plan?.bestFor ?? "",
    features: (plan?.features ?? []).join("\n"),
    basePlanId: plan?.basePlanId ?? "",
    sortOrder: String(plan?.sortOrder ?? plans.length + 1),
    isFeatured: plan?.isFeatured ?? false,
  });
  const [fees, setFees] = useState<FeeDraft[]>(() => (plan?.fees.length ? plan.fees.map(toDraft) : [toDraft()]));
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setFee = (key: string, patch: Partial<FeeDraft>) => setFees((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function save() {
    const feeRows = fees.filter((f) => f.gradeFrom || f.gradeTo || f.rate);
    if (feeRows.some((f) => !f.gradeFrom || !f.gradeTo || !f.rate)) {
      toast.error("Each fee row needs a from class, to class and rate.");
      return;
    }
    const payload = {
      name: form.name.trim(),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      bestFor: form.bestFor.trim() || null,
      features: form.features.split("\n").map((s) => s.trim()).filter(Boolean),
      basePlanId: form.basePlanId || null,
      sortOrder: Number(form.sortOrder) || 0,
      isFeatured: form.isFeatured,
      fees: feeRows.map((f) => ({
        gradeFrom: Number(f.gradeFrom),
        gradeTo: Number(f.gradeTo),
        stageLabel: f.stageLabel.trim() || null,
        rate: Number(f.rate),
        rateMax: f.rateMax ? Number(f.rateMax) : null,
        note: f.note.trim() || null,
      })),
    };
    setBusy(true);
    try {
      if (plan) {
        await fetchJson(`/api/learning-plans/${plan.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast.success(`${payload.name} saved`);
      } else {
        await fetchJson("/api/learning-plans", { method: "POST", body: JSON.stringify({ ...payload, code: form.code.trim() }) });
        toast.success(`${payload.name} created`);
      }
      await onSaved();
    } catch (error) {
      toastError(error, "Could not save the plan.");
    } finally {
      setBusy(false);
    }
  }

  const label = "flex flex-col gap-1 text-xs font-medium text-muted";
  const small = "h-10";

  return (
    <section className="rounded-2xl border-2 border-ink/15 bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold text-ink">{plan ? `Edit ${plan.name}` : "New plan"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Name
          <Input className={small} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Plan A+" />
        </label>
        <label className={label}>
          Tagline
          <Input className={small} value={form.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Premium Academic Care" />
        </label>
        {!plan ? (
          <label className={label}>
            Code (permanent)
            <Input className={small} value={form.code} onChange={(e) => set("code", e.target.value)} placeholder="plan-b" />
          </label>
        ) : null}
        <label className={label}>
          Builds on
          <select
            className="h-10 rounded-xl border border-border bg-white px-3 text-sm text-ink"
            value={form.basePlanId}
            onChange={(e) => set("basePlanId", e.target.value)}
          >
            <option value="">Nothing — standalone plan</option>
            {plans
              .filter((p) => p.id !== plan?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  Everything in {p.name}
                </option>
              ))}
          </select>
        </label>
        <label className={cn(label, "sm:col-span-2")}>
          Description
          <Textarea className="min-h-20" value={form.description} onChange={(e) => set("description", e.target.value)} />
        </label>
        <label className={cn(label, "sm:col-span-2")}>
          Best suited for
          <Input className={small} value={form.bestFor} onChange={(e) => set("bestFor", e.target.value)} />
        </label>
        <label className={cn(label, "sm:col-span-2")}>
          {form.basePlanId ? "Extra features (one per line — the base plan's features are included automatically)" : "Features (one per line)"}
          <Textarea className="min-h-40" value={form.features} onChange={(e) => set("features", e.target.value)} />
        </label>
        <label className={label}>
          Display order
          <Input className={small} type="number" min={0} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" checked={form.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
          Show as recommended
        </label>
      </div>

      <h3 className="mb-2 mt-6 text-sm font-semibold text-ink">Class-wise hourly fees (₹ per hour)</h3>
      <div className="flex flex-col gap-2">
        {fees.map((f) => (
          <div key={f.key} className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 sm:grid-cols-[70px_70px_1fr_100px_100px_1.4fr_auto] sm:items-center">
            <Input className={small} type="number" min={1} max={12} aria-label="From class" placeholder="From" value={f.gradeFrom} onChange={(e) => setFee(f.key, { gradeFrom: e.target.value })} />
            <Input className={small} type="number" min={1} max={12} aria-label="To class" placeholder="To" value={f.gradeTo} onChange={(e) => setFee(f.key, { gradeTo: e.target.value })} />
            <Input className={cn(small, "col-span-2 sm:col-span-1")} aria-label="Stage label" placeholder="Stage, e.g. Primary" value={f.stageLabel} onChange={(e) => setFee(f.key, { stageLabel: e.target.value })} />
            <Input className={small} type="number" min={1} aria-label="Rate per hour (rupees)" placeholder="₹ / hour" value={f.rate} onChange={(e) => setFee(f.key, { rate: e.target.value })} />
            <Input className={small} type="number" min={1} aria-label="Upper rate for a range (optional)" placeholder="Up to (opt.)" value={f.rateMax} onChange={(e) => setFee(f.key, { rateMax: e.target.value })} />
            <Input className={cn(small, "col-span-2 sm:col-span-1")} aria-label="Note" placeholder="Note shown to students (optional)" value={f.note} onChange={(e) => setFee(f.key, { note: e.target.value })} />
            <Button size="sm" variant="ghost" aria-label="Remove class group" onClick={() => setFees((rows) => rows.filter((r) => r.key !== f.key))}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ))}
        <div>
          <Button size="sm" variant="secondary-outline" onClick={() => setFees((rows) => [...rows, toDraft()])}>
            <Plus className="h-4 w-4" aria-hidden /> Add class group
          </Button>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="primary-black"
          onClick={save}
          disabled={busy || !form.name.trim() || !form.tagline.trim() || !form.description.trim() || (!plan && !form.code.trim())}
        >
          {busy ? "Saving…" : plan ? "Save changes" : "Create plan"}
        </Button>
      </div>
    </section>
  );
}
