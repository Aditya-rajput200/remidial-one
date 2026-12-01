"use client";

import { BarChart3 } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { AdminBreadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { cn } from "@/lib/cn";

type Row = {
  gradeId: string;
  subjectId: string;
  grade: string;
  subject: string;
  teachers: number;
  teachersWithRoom: number;
  activeStudents: number;
  unassigned: number;
  openLeads: number;
  demand: number;
  demandLevel: "NONE" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  excessCapacity: boolean;
};
type Report = { rows: Row[]; unplacedRequirements: number; overloaded: number; idle: number; activeTeachers: number };

const LEVEL_STYLE: Record<Row["demandLevel"], string> = {
  CRITICAL: "bg-error-soft text-error border-error/30",
  HIGH: "bg-amber-50 text-amber-800 border-amber-200",
  MEDIUM: "bg-sky-50 text-sky-800 border-sky-200",
  LOW: "bg-lime-soft text-ink border-lime/40",
  NONE: "bg-surface text-muted border-border",
};
const LEVEL_LABEL: Record<Row["demandLevel"], string> = {
  CRITICAL: "No teacher",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  NONE: "No demand",
};

export default function CapacityPage() {
  const { data } = useApi<Report>("/api/admin/teachers/capacity");

  return (
    <div className="flex flex-col gap-5">
      <AdminBreadcrumbs
        items={[
          { name: "Teachers", path: "/admin/mentors" },
          { name: "Capacity & demand", path: "/admin/mentors/capacity" },
        ]}
      />
      <PageHeader
        title="Teacher capacity & demand"
        description="Live, per class band and subject: active teachers (and how many still have room) against enrolled students plus open leads asking for it."
      />
      {!data ? (
        <SkeletonTable rows={8} cols={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Active teachers" value={data.activeTeachers} />
            <Tile label="Teachers with no students" value={data.idle} hint="Could take more" />
            <Tile label="Over their student cap" value={data.overloaded} hint="Rebalance" />
            <Tile label="Enrolments without a class" value={data.unplacedRequirements} hint="Class not recorded — can't be placed in a band" />
          </div>
          {data.rows.length === 0 ? (
            <EmptyState icon={BarChart3} title="Nothing to show yet" description="Add subjects and classes to teacher profiles, and enrol students." />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border bg-white">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                    <th className="px-3 py-3 font-medium">Class</th>
                    <th className="px-3 py-3 font-medium">Subject</th>
                    <th className="px-3 py-3 font-medium">Teachers</th>
                    <th className="px-3 py-3 font-medium">With room</th>
                    <th className="px-3 py-3 font-medium">Enrolled</th>
                    <th className="px-3 py-3 font-medium">Without teacher</th>
                    <th className="px-3 py-3 font-medium">Open leads</th>
                    <th className="px-3 py-3 font-medium">Demand</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={`${r.gradeId}:${r.subjectId}`} className="border-b border-border last:border-0">
                      <td className="px-3 py-2.5 text-ink">{r.grade}</td>
                      <td className="px-3 py-2.5 text-ink">{r.subject}</td>
                      <td className="px-3 py-2.5">{r.teachers}</td>
                      <td className="px-3 py-2.5">{r.teachersWithRoom}</td>
                      <td className="px-3 py-2.5">{r.activeStudents}</td>
                      <td className={cn("px-3 py-2.5", r.unassigned > 0 && "font-semibold text-error")}>{r.unassigned}</td>
                      <td className="px-3 py-2.5">{r.openLeads}</td>
                      <td className="px-3 py-2.5">
                        <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", LEVEL_STYLE[r.demandLevel])}>
                          {LEVEL_LABEL[r.demandLevel]}
                        </span>
                        {r.excessCapacity ? <span className="ml-2 text-xs text-muted">spare capacity</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted">
            Demand level = (enrolled students + open leads) ÷ teachers with room: under 2 low, 2–4 medium, 4+ high; demand with no
            teacher is flagged. Teachers count once per class band and subject they list.
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-ink">{value}</div>
      {hint ? <div className="text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
