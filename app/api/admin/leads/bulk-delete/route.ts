import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { deleteLeads } from "@/lib/leads/deleteLeads";

const schema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(500) });

/** Deletes the selected leads. Any with a paid demo booking are skipped and reported back. */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("leads.manage");
    const { ids } = schema.parse(await request.json());
    const result = await deleteLeads(ids, actor.id);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
