"use client";

import type { CSSProperties } from "react";
import { useApi } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { cn } from "@/lib/cn";
import type { enrollmentFunnel, studentAnalytics } from "@/lib/finance/students";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { BarList, ErrorCard, fmtValue, KpiCard, PageSkeleton, Panel, SectionTitle, SelectInput, Shimmer, Stat, type KpiLike } from "@/components/admin/finance/ui";
import { FIN_VIZ, TrendChart } from "@/components/admin/finance/charts";

type Students = Awaited<ReturnType<typeof studentAnalytics>>;
type Funnel = Awaited<ReturnType<typeof enrollmentFunnel>>;

function Funnel({ qs }: { qs: string }) {
  const { data, error } = useApi<Funnel>(`/api/admin/finance/students/funnel?${qs}`, { keepPreviousData: true });
  if (error) return <ErrorCard error={error} />;
  if (!data) return <Shimmer className="h-80 rounded-2xl" />;
  const leads = data.steps.find((s) => s.key === "leads")?.value ?? 0;
  return (
    <Panel
      title="Enrollment funnel"
      description={`${data.cohort.definition} Lead → paid ${fmtValue(data.leadToPaidPct, "pct")} · demo → paid ${fmtValue(data.demoToPaidPct, "pct")}.`}
      index={1}
    >
      <ol className="flex flex-col gap-2">
        {data.steps.map((s, i) => {
          const isVisitors = s.key === "visitors";
          const width = isVisitors ? 100 : leads ? Math.max(2, ((s.value ?? 0) / leads) * 100) : 2;
          return (
            <li key={s.key} className="grid grid-cols-[minmax(110px,160px)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-muted">{s.label}</span>
              <div className="h-7 w-full overflow-hidden rounded-lg bg-surface">
                <div
                  className={cn("fin-bar flex h-7 items-center rounded-lg px-2 text-xs font-semibold tabular-nums", isVisitors ? "bg-surface-alt text-muted" : "text-white")}
                  style={{ width: `${width}%`, backgroundColor: isVisitors ? undefined : i <= 2 ? FIN_VIZ.limeDeep : FIN_VIZ.lime, "--i": i } as CSSProperties}
                >
                  {fmtValue(s.value, "count")}
                </div>
              </div>
              <span className="w-28 text-right text-xs tabular-nums text-muted-2">
                {"fromPreviousPct" in s && s.fromPreviousPct !== null ? `${fmtValue(s.fromPreviousPct, "pct")} of prev.` : "note" in s && s.note ? s.note : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

export default function FinanceStudentsPage() {
  const { qs } = useRangeQuery();
  const { get, set } = useUrlState();
  const grade = get("grade");
  const pkg = get("package");
  const filterQs = new URLSearchParams(qs);
  if (grade) filterQs.set("grade", grade);
  if (pkg) filterQs.set("package", pkg);
  const { data, error, refresh } = useApi<Students>(`/api/admin/finance/students?${filterQs}`, { keepPreviousData: true });
  // Unfiltered call for the filter options.
  const { data: all } = useApi<Students>(`/api/admin/finance/students?${qs}`, { keepPreviousData: true });
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const k = data.kpis;
  const flow = (key: string, label: string, c: (typeof k)["registered"], formula: string): KpiLike => ({ key, label, unit: "count", value: c.current, comparison: c, formula, source: "StudentProfile / Booking / Payment" });
  const now = (key: string, label: string, value: number, formula: string): KpiLike => ({ key, label, unit: "count", value, comparison: null, formula, source: "StudentPackage / Booking", basis: "current" });
  const kpis: KpiLike[] = [
    flow("registered", "Registered students", k.registered, "All student profiles created up to the range end."),
    flow("new", "New students", k.newStudents, "Student profiles created in the range."),
    flow("active", "Active students", k.active, "Students with at least one completed class in the range."),
    flow("paying", "Paying students", k.paying, "Students with a captured package payment in the range."),
    now("pending", "Pending payment", k.pendingPayments, "Students with a package awaiting payment."),
    now("exhausted", "Credits exhausted", k.exhaustedCredits, "Packages used up with no active package."),
    now("expiring", "Package expiring soon", k.approachingExpiry, "Active packages ending soon (see Settings for the window)."),
    now("inactive", "Inactive (30 days)", k.inactive, "Registered students with no completed class in the last 30 days."),
  ];
  const b = data.breakdowns;
  const r = data.retention;
  const gradeOptions = [{ value: "", label: "All grades" }, ...(all?.breakdowns.grade ?? b.grade).filter((g) => g.label !== "Not recorded").map((g) => ({ value: g.label, label: g.label }))];
  const pkgOptions = [{ value: "", label: "All packages" }, ...(all?.breakdowns.package ?? b.package).filter((g) => g.label !== "Not recorded").map((g) => ({ value: g.label, label: g.label }))];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((kpi, i) => (
          <KpiCard key={kpi.key} kpi={kpi} index={i} />
        ))}
      </div>
      <Funnel qs={qs} />
      <SectionTitle hint={`${data.filteredCount.toLocaleString("en-IN")} students match`}>Breakdowns</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <SelectInput className="w-auto min-w-[160px]" aria-label="Filter by grade" value={grade} onChange={(e) => set({ grade: e.target.value })} options={gradeOptions} />
        <SelectInput className="w-auto min-w-[180px]" aria-label="Filter by package" value={pkg} onChange={(e) => set({ package: e.target.value })} options={pkgOptions} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="By grade" index={0}><BarList rows={b.grade} /></Panel>
        <Panel title="By board" index={1}><BarList rows={b.board} /></Panel>
        <Panel title="By subject" index={2}><BarList rows={b.subject} /></Panel>
        <Panel title="By city" index={3}><BarList rows={b.city} /></Panel>
        <Panel title="By package" index={4}><BarList rows={b.package} /></Panel>
        <Panel title="By teacher" index={5}><BarList rows={b.teacher} /></Panel>
        <Panel title="By lead source" index={6}><BarList rows={b.source} /></Panel>
        <Panel title="Active vs inactive" index={7}><BarList rows={b.activeVsInactive} /></Panel>
        <Panel title="Paying vs never paid" index={8}><BarList rows={b.payingVsNot} /></Panel>
      </div>
      <Panel title="Registrations by month" index={2}>
        <TrendChart unit="count" height={220} data={b.registrations.map((x) => ({ label: x.label, value: x.value }))} series={[{ key: "value", label: "Registrations", color: FIN_VIZ.lime }]} />
      </Panel>
      <Panel title="Retention" description="Churn = active last period but not this period. Renewal = paying students who bought a second package." index={3}>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Monthly active rate" value={fmtValue(r.monthlyActiveRatePct, "pct")} />
          <Stat label="Package renewal rate" value={fmtValue(r.renewalRatePct, "pct")} sub={`${r.renewed} of ${r.everPaid}`} />
          <Stat label="Churn" value={fmtValue(r.churnPct, "pct")} sub={`${r.churned} students`} tone={(r.churnPct ?? 0) > 20 ? "bad" : undefined} />
          <Stat label="New-student retention" value={fmtValue(r.newStudentRetentionPct, "pct")} sub={`cohort of ${r.newStudentCohort}`} />
          <Stat label="Almost out of credits" value={fmtValue(r.lowCredit, "count")} />
          <Stat label="Paying, no class in 14 days" value={fmtValue(r.payingNotAttending14d, "count")} tone={r.payingNotAttending14d ? "bad" : undefined} />
        </div>
      </Panel>
    </div>
  );
}
