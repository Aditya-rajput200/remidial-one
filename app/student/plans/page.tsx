"use client";

import { useState } from "react";
import { Check, Info, Layers, Minus, Star } from "lucide-react";
import { useApi, fetchJson, invalidateApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonCardGrid } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { classGroupLabel, formatRate, premiumPercent, type StudentPlan, type StudentPlansResponse } from "@/lib/plans/shared";

/**
 * Plan A / Plan A+ with the hourly fee for the student's own class. Interest
 * goes to the team as a student query, so it lands in the existing support
 * queue instead of a new inbox.
 */
export default function StudentPlansPage() {
  const { data } = useApi<StudentPlansResponse>("/api/student/plans");
  const [requested, setRequested] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);

  if (!data) return <SkeletonCardGrid count={2} />;

  const { plans, classNumber } = data;
  if (plans.length === 0) {
    return <EmptyState icon={Layers} title="Plans coming soon" description="Our learning plans aren't published yet. Please check back shortly." />;
  }

  const classKnown = classNumber != null;
  const anyCovered = plans.some((p) => p.fee);
  const byId = new Map(plans.map((p) => [p.id, p]));

  async function interested(plan: StudentPlan) {
    setSending(plan.id);
    const fee = plan.fee ? ` (${classGroupLabel(plan.fee)}, ${formatRate(plan.fee)}/hour)` : "";
    try {
      await fetchJson("/api/queries", {
        method: "POST",
        body: JSON.stringify({
          category: "OTHER",
          description: `I'm interested in ${plan.name} – ${plan.tagline}${fee}. Please contact me with the next steps.`,
        }),
      });
      setRequested((s) => new Set(s).add(plan.id));
      invalidateApi("/api/queries");
      toast.success("Request sent — our team will get in touch with you soon.");
    } catch (error) {
      toastError(error, "Could not send your request.");
    } finally {
      setSending(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Plans & Fees"
        description={
          classKnown
            ? `One-to-one learning plans and hourly fees for Class ${classNumber}. Every hour is fully one-to-one with your teacher.`
            : "One-to-one learning plans and our class-wise hourly fees. Every hour is fully one-to-one with your teacher."
        }
      />

      {!classKnown || !anyCovered ? (
        <div className="flex gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-ink">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
          <p>
            {classKnown
              ? `We don't have a published fee for Class ${classNumber} yet — your counsellor will share it. Here are the fees for every class group.`
              : "Your class isn't set on your profile yet, so here are the fees for every class group. Ask your counsellor to update your class to see just yours."}
          </p>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {plans.map((plan) => {
          const base = plan.basePlan ? byId.get(plan.basePlan.id) : null;
          const pct = plan.fee && base?.fee ? premiumPercent(plan.fee, base.fee) : null;
          return (
            <article
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-white p-5 sm:p-6",
                plan.isFeatured ? "border-lime ring-1 ring-lime" : "border-border",
              )}
            >
              {plan.isFeatured ? (
                <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-lime px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Star className="h-3 w-3" aria-hidden /> Recommended
                </span>
              ) : null}
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-2">{plan.tagline}</div>
              <h2 className="mt-1 text-2xl font-semibold text-ink">{plan.name}</h2>

              <div className="mt-3">
                {plan.fee ? (
                  <>
                    <span className="text-3xl font-semibold tracking-tight text-ink">{formatRate(plan.fee)}</span>
                    <span className="text-sm text-muted"> / hour</span>
                    <div className="mt-0.5 text-xs text-muted">
                      {classGroupLabel(plan.fee)}
                      {plan.fee.stageLabel ? ` · ${plan.fee.stageLabel}` : ""}
                      {pct ? ` · +${pct}% over ${base!.name}` : ""}
                    </div>
                    {plan.fee.note ? <div className="mt-1 text-xs text-muted-2">{plan.fee.note}</div> : null}
                  </>
                ) : classKnown && anyCovered ? (
                  <span className="text-sm text-muted">Fee shared by your counsellor</span>
                ) : (
                  <ul className="mt-1 divide-y divide-border text-sm">
                    {plan.fees.map((f) => (
                      <li key={f.id} className="flex justify-between gap-3 py-1.5">
                        <span className="text-muted">{classGroupLabel(f)}</span>
                        <span className="font-medium text-ink">{formatRate(f)} /hr</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <p className="mt-4 text-sm text-muted">{plan.description}</p>

              <div className="mt-4 flex-1">
                {plan.basePlan ? (
                  <p className="mb-2 text-sm font-medium text-ink">
                    Everything in {plan.basePlan.name} ({plan.basePlan.features.length} features), plus:
                  </p>
                ) : null}
                <ul className="grid gap-1.5 text-sm text-ink">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden /> {f}
                    </li>
                  ))}
                </ul>
              </div>

              {plan.bestFor ? (
                <p className="mt-4 rounded-xl bg-surface p-3 text-xs text-muted">
                  <span className="font-semibold text-ink">Best suited for: </span>
                  {plan.bestFor}
                </p>
              ) : null}

              <Button
                className="mt-5 w-full"
                size="md"
                variant={plan.isFeatured ? "primary-lime" : "primary-black"}
                disabled={requested.has(plan.id) || sending === plan.id}
                onClick={() => interested(plan)}
              >
                {requested.has(plan.id) ? "Request sent" : sending === plan.id ? "Sending…" : `I'm interested in ${plan.name}`}
              </Button>
            </article>
          );
        })}
      </div>

      {plans.length > 1 ? <CompareTable plans={plans} /> : null}

      <p className="text-xs text-muted">
        All fees are in Indian Rupees (INR) and charged per hour of one-to-one teaching. Questions about plans or billing? Raise a query and
        your counsellor will help.
      </p>
    </div>
  );
}

function CompareTable({ plans }: { plans: StudentPlan[] }) {
  const has = (p: StudentPlan) => new Set([...(p.basePlan?.features ?? []), ...p.features]);
  const sets = plans.map(has);
  const rows: string[] = [];
  for (const p of plans) for (const f of [...(p.basePlan?.features ?? []), ...p.features]) if (!rows.includes(f)) rows.push(f);

  return (
    <section className="rounded-2xl border border-border bg-white p-5 sm:p-6">
      <h2 className="mb-3 text-base font-semibold text-ink sm:text-lg">Compare plans</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
              <th className="py-2 pr-3 font-medium">Feature</th>
              {plans.map((p) => (
                <th key={p.id} className="px-3 py-2 text-center font-medium">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f} className="border-b border-border last:border-0">
                <td className="py-2 pr-3 text-ink">{f}</td>
                {plans.map((p, i) => (
                  <td key={p.id} className="px-3 py-2 text-center">
                    {sets[i].has(f) ? (
                      <Check className="mx-auto h-4 w-4 text-lime-deep" aria-label="Included" />
                    ) : (
                      <Minus className="mx-auto h-4 w-4 text-muted-2" aria-label="Not included" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="pt-3 pr-3 font-medium text-ink">Your hourly fee</td>
              {plans.map((p) => (
                <td key={p.id} className="px-3 pt-3 text-center font-semibold text-ink">
                  {p.fee ? formatRate(p.fee) : "—"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
