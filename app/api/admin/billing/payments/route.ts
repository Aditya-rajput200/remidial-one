import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requirePermission } from "@/lib/auth/rbac";
import { adminPayments } from "@/lib/billing/queries";

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
const rupees = (m: number) => (m / 100).toFixed(2);

/** Transactions table: search, filters, sorting, pagination; ?format=csv exports (opens in Excel). */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("payments.read");
    const sp = request.nextUrl.searchParams;
    const csv = sp.get("format") === "csv";
    const date = (k: string) => {
      const v = sp.get(k);
      if (!v) return undefined;
      const d = new Date(v);
      return Number.isNaN(d.getTime()) ? undefined : d;
    };
    const result = await adminPayments({
      q: sp.get("q")?.trim() || undefined,
      status: sp.get("status") || undefined,
      cycle: sp.get("cycle") || undefined,
      from: date("from"),
      to: date("to"),
      sort: sp.get("sort") === "amount" ? "amount" : "date",
      dir: sp.get("dir") === "asc" ? "asc" : "desc",
      page: csv ? 1 : Number(sp.get("page") ?? 1) || 1,
      pageSize: csv ? 500 : Number(sp.get("pageSize") ?? 25) || 25,
    });
    if (!csv) return NextResponse.json(result);
    const header = ["Transaction ID", "Student ID", "Student", "Parent", "Package", "Plan", "Original (INR)", "Discount (INR)", "Final (INR)", "Refunded (INR)", "Method", "Status", "Created", "Paid", "Razorpay payment", "Invoice"];
    const lines = result.rows.map((r) =>
      [r.id, r.studentCode, r.studentName, r.parentName, r.packageName, r.billingCycle, rupees(r.originalMinor), rupees(r.discountMinor), rupees(r.finalMinor), rupees(r.refundedMinor), r.method, r.status, r.createdAt, r.paidAt, r.reference, r.invoice?.number]
        .map(csvCell)
        .join(","),
    );
    return new NextResponse("﻿" + [header.map(csvCell).join(","), ...lines].join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="payments-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
