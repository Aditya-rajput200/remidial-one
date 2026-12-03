import { NextResponse, type NextRequest } from "next/server";
import { requireUser, getEffectivePermissions } from "@/lib/auth/rbac";
import { financeErrorResponse, rangeFromRequest } from "@/lib/finance/route";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { REPORTS, buildReport, type Report, type ReportColumn } from "@/lib/finance/reports";
import { buildCsv, buildXlsx, type XlsxCell } from "@/lib/finance/export/xlsx";
import { FinanceNotFoundError } from "@/lib/finance/errors";
import { ForbiddenError } from "@/lib/auth/errors";

export const maxDuration = 120;

function cellFor(col: ReportColumn, v: string | number | null | undefined, forXlsx: boolean): XlsxCell {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") {
    if (col.type === "money") return forXlsx ? { v: v / 100, fmt: "money" } : (v / 100).toFixed(2);
    if (col.type === "pct") return forXlsx ? { v, fmt: "pct" } : v.toFixed(2);
    return forXlsx ? { v, fmt: "int" } : v;
  }
  return v;
}

function table(report: Report, forXlsx: boolean): XlsxCell[][] {
  const header = report.columns.map((c) => (c.type === "money" ? `${c.label} (INR)` : c.label));
  const body = report.rows.map((r) => report.columns.map((c) => cellFor(c, r[c.key], forXlsx)));
  const totals = report.totals ? [report.columns.map((c, i) => (i === 0 ? String(report.totals![c.key] ?? "Total") : cellFor(c, report.totals![c.key], forXlsx)))] : [];
  return [header, ...body, ...totals];
}

/**
 * GET /api/admin/finance/reports/:key?range=…&format=json|csv|xlsx
 * json powers the on-screen view and the print-to-PDF page; csv/xlsx are
 * downloads and need reports.export on top of the report's own permission.
 * Every download is written to the audit log.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ key: string }> }) {
  try {
    const user = await requireUser();
    if (!checkRateLimit(`finance:${user.id}:report`, 30, 60_000)) throw new RateLimitedError();
    const { key } = await context.params;
    const meta = REPORTS.find((r) => r.key === key);
    if (!meta) throw new FinanceNotFoundError("Unknown report");
    const perms = await getEffectivePermissions(user.id, user.role);
    const format = request.nextUrl.searchParams.get("format") ?? "json";
    if (!perms.has(meta.permission) || (format !== "json" && !perms.has("reports.export"))) throw new ForbiddenError();

    const { range } = rangeFromRequest(request);
    const report = await buildReport(key, range);
    const generatedAt = new Date();
    const header = {
      name: meta.title,
      range: `${range.label} (${range.fromKey} to ${range.toKey})`,
      generatedAt: generatedAt.toISOString(),
      generatedBy: user.name,
      currency: "INR",
    };
    if (format === "json") return NextResponse.json({ ...header, report });

    await recordAuditLog({ actorId: user.id, action: "finance.report.export", resourceType: "FinanceReport", resourceId: key, metadata: { format, from: range.fromKey, to: range.toKey } });
    const fileBase = `remedialone-${key}-${range.fromKey}-to-${range.toKey}`;
    const meta1: XlsxCell[][] = [
      ["RemedialOne", meta.title],
      ["Date range", header.range],
      ["Generated", generatedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"],
      ["Currency", "INR (amounts in rupees)"],
    ];
    if (format === "csv") {
      const csv = buildCsv([...(meta1 as (string | number | null)[][]), [], ...(table(report, false) as (string | number | null)[][]), [], ["Definitions"], ...report.definitions.map((d) => [d])]);
      return new NextResponse(csv, {
        headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${fileBase}.csv"`, "cache-control": "no-store" },
      });
    }
    if (format === "xlsx") {
      const rows = table(report, true);
      const bytes = buildXlsx([
        { name: meta.title, rows, boldRows: report.totals ? [0, rows.length - 1] : [0] },
        { name: "About", rows: [...meta1, [], ["Definitions"], ...report.definitions.map((d) => [d] as XlsxCell[])], boldRows: [0, 5] },
      ]);
      return new NextResponse(bytes as unknown as BodyInit, {
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="${fileBase}.xlsx"`,
          "cache-control": "no-store",
        },
      });
    }
    return NextResponse.json({ error: "format must be json, csv or xlsx" }, { status: 400 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
