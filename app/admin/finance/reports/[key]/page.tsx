"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft, FileSpreadsheet, Printer } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import type { Report } from "@/lib/finance/reports";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { ErrorCard, fmtDate, fmtValue, GhostButton, PageSkeleton, PrimaryButton } from "@/components/admin/finance/ui";

type Payload = { name: string; range: string; generatedAt: string; generatedBy: string | null; currency: string; report: Report };

function cell(type: Report["columns"][number]["type"], v: string | number | null | undefined) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return type === "money" ? fmtValue(v, "money", { exact: true }) : type === "pct" ? fmtValue(v, "pct") : v.toLocaleString("en-IN");
  if (type === "date") return fmtDate(v);
  return v;
}

export default function FinanceReportViewPage() {
  const { key } = useParams<{ key: string }>();
  const { qs } = useRangeQuery();
  const { can } = usePermissions();
  const { data, error, refresh } = useApi<Payload>(`/api/admin/finance/reports/${key}?${qs}&format=json`, { keepPreviousData: true });
  useEffect(() => {
    document.body.classList.add("fin-printing");
    return () => document.body.classList.remove("fin-printing");
  }, []);
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const r = data.report;
  const numeric = (t: string) => t === "money" || t === "pct" || t === "int";
  return (
    <div className="flex flex-col gap-4">
      <div className="fin-no-print flex flex-wrap items-center gap-2">
        <Link href={`/admin/finance/reports?${qs}`} className="mr-auto inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All reports
        </Link>
        {can("reports.export") ? (
          <>
            <a href={`/api/admin/finance/reports/${key}?${qs}&format=xlsx`} download>
              <GhostButton type="button"><FileSpreadsheet className="h-4 w-4 text-lime-deep" aria-hidden /> Excel</GhostButton>
            </a>
            <PrimaryButton onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Print / save as PDF</PrimaryButton>
          </>
        ) : null}
      </div>
      <article className="fin-print-area fin-rise rounded-2xl border border-border bg-white p-6 sm:p-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lime-deep">RemedialOne</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{data.name}</h2>
            <p className="mt-1 text-sm text-muted">{data.range}</p>
          </div>
          <dl className="text-right text-xs text-muted">
            <div>Generated {new Date(data.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</div>
            {data.generatedBy ? <div>by {data.generatedBy}</div> : null}
            <div>Currency: {data.currency}</div>
          </dl>
        </header>
        {r.rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No records in this range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border-strong text-muted">
                  {r.columns.map((c) => (
                    <th key={c.key} className={`whitespace-nowrap px-2 py-2 font-semibold ${numeric(c.type) ? "text-right" : "text-left"}`}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, i) => (
                  <tr key={i} className="border-b border-border last:border-0 even:bg-surface/50">
                    {r.columns.map((c) => (
                      <td key={c.key} className={`whitespace-nowrap px-2 py-1.5 ${numeric(c.type) ? "text-right tabular-nums" : "text-left"}`}>{cell(c.type, row[c.key])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {r.totals ? (
                <tfoot>
                  <tr className="border-t-2 border-ink font-semibold">
                    {r.columns.map((c, i) => (
                      <td key={c.key} className={`whitespace-nowrap px-2 py-2 ${numeric(c.type) ? "text-right tabular-nums" : "text-left"}`}>{i === 0 ? String(r.totals![c.key] ?? "Total") : cell(c.type, r.totals![c.key])}</td>
                    ))}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        )}
        <footer className="mt-6 border-t border-border pt-3">
          <p className="text-xs font-semibold text-ink">Definitions</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted">
            {r.definitions.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </footer>
      </article>
    </div>
  );
}
