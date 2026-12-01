import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { parsePagination } from "@/lib/api/pagination";
import { listLeads, leadViewCounts, parseLeadFilters } from "@/lib/leads/queries";
import { createLeadManually } from "@/lib/leads/service";
import { createLeadSchema } from "@/lib/validation/leadManagement";

// Lead Management (Inquiry Management). Server-side paginated and filtered;
// the list page keeps the filters in its URL so Back restores them.
export async function GET(request: NextRequest) {
  try {
    const viewer = await requirePermission("leads.read");
    const sp = request.nextUrl.searchParams;
    const filters = parseLeadFilters(sp, parsePagination(sp));
    const [{ leads, total }, counts] = await Promise.all([listLeads(filters, viewer.id), leadViewCounts()]);
    return NextResponse.json({ leads, total, counts, limit: filters.limit, offset: filters.offset });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("leads.manage");
    const body = createLeadSchema.parse(await request.json());
    const lead = await createLeadManually(actor, { ...body, email: body.email ?? null });
    return NextResponse.json({ id: lead.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
