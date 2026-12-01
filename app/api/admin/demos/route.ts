import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { parsePagination } from "@/lib/api/pagination";
import { listDemos, type DemoView } from "@/lib/demos/queries";
import { bookDemo } from "@/lib/demos/service";
import { bookDemoSchema } from "@/lib/validation/demos";

const VIEWS: DemoView[] = ["upcoming", "past", "completed", "cancelled", "rescheduled", "all"];

export async function GET(request: NextRequest) {
  try {
    const viewer = await requirePermission("leads.read");
    const sp = request.nextUrl.searchParams;
    const view = (VIEWS as string[]).includes(sp.get("view") ?? "") ? (sp.get("view") as DemoView) : "upcoming";
    const { limit, offset } = parsePagination(sp);
    const result = await listDemos({
      view,
      q: sp.get("q")?.trim() || undefined,
      mentorId: sp.get("mentorId") || undefined,
      counselor: sp.get("counselor") || undefined,
      viewerId: viewer.id,
      limit,
      offset,
    });
    return NextResponse.json({ ...result, limit, offset });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("demos.manage");
    const { leadId, ...input } = bookDemoSchema.parse(await request.json());
    const result = await bookDemo(actor, leadId, input);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
