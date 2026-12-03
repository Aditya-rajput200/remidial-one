import { financeRoute, rangeFromRequest } from "@/lib/finance/route";
import { listPayments } from "@/lib/finance/revenue";

const STATUSES = new Set(["CREATED", "PENDING", "PAID", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED", "AUTHORIZED", "CANCELLED", "EXPIRED"]);

export const GET = financeRoute("payments.read", async ({ request }) => {
  const { range } = rangeFromRequest(request);
  const sp = request.nextUrl.searchParams;
  const status = sp.get("status") ?? "";
  const purpose = sp.get("purpose");
  return listPayments(range, {
    page: Math.max(1, Number(sp.get("page")) || 1),
    pageSize: Math.min(100, Math.max(5, Number(sp.get("pageSize")) || 25)),
    status: STATUSES.has(status) ? status : undefined,
    q: sp.get("q")?.trim().slice(0, 100) || undefined,
    purpose: purpose === "package" || purpose === "demo" ? purpose : undefined,
    sort: sp.get("sort") === "amount" ? "amount" : "date",
    dir: sp.get("dir") === "asc" ? "asc" : "desc",
  });
});
