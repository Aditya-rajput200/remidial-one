"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Eye, FileSpreadsheet, FileText, Lock } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import type { REPORTS } from "@/lib/finance/reports";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { ErrorCard, PageSkeleton, SectionTitle } from "@/components/admin/finance/ui";

type Catalogue = { reports: (typeof REPORTS)[number][]; canExport: boolean };

export default function FinanceReportsPage() {
  const { qs, label, fromKey, toKey } = useRangeQuery();
  const { data, error, refresh } = useApi<Catalogue>("/api/admin/finance/reports");
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const groups = [...new Set(data.reports.map((r) => r.group))];
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">
        Every report uses the date range above ({label}{fromKey ? `, ${fromKey} to ${toKey}` : ""}). Downloads include the range, the date generated, currency and the definitions used.
        {!data.canExport ? (
          <span className="ml-1 inline-flex items-center gap-1 text-warning">
            <Lock className="h-3.5 w-3.5" aria-hidden /> You can view reports; downloading needs the reports.export permission.
          </span>
        ) : null}
      </p>
      {groups.map((g) => (
        <div key={g}>
          <SectionTitle>{g}</SectionTitle>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.reports
              .filter((r) => r.group === g)
              .map((r, i) => (
                <li key={r.key} className="fin-rise fin-card flex flex-col justify-between gap-4 rounded-2xl border border-border bg-white p-4" style={{ "--i": i } as CSSProperties}>
                  <div>
                    <p className="font-semibold text-ink">{r.title}</p>
                    <p className="mt-1 text-sm text-muted">{r.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link href={`/admin/finance/reports/${r.key}?${qs}`} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-xs font-medium text-white transition-colors hover:bg-ink-soft">
                      <Eye className="h-3.5 w-3.5" aria-hidden /> View{data.canExport ? " / PDF" : ""}
                    </Link>
                    {data.canExport ? (
                      <>
                        <a href={`/api/admin/finance/reports/${r.key}?${qs}&format=xlsx`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-medium text-ink transition-colors hover:border-ink/40" download>
                          <FileSpreadsheet className="h-3.5 w-3.5 text-lime-deep" aria-hidden /> Excel
                        </a>
                        <a href={`/api/admin/finance/reports/${r.key}?${qs}&format=csv`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-medium text-ink transition-colors hover:border-ink/40" download>
                          <FileText className="h-3.5 w-3.5 text-muted" aria-hidden /> CSV
                        </a>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
