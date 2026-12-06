import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { purgeUser, PurgeRefusedError } from "@/lib/admin/purgeUser";

type Ctx = { params: Promise<{ id: string }> };

/** Preview: what "Delete permanently" would remove — a dry run, rolled back, nothing changes. */
export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const actor = await requirePermission("users.delete");
    const { id } = await params;
    const summary = await purgeUser(id, actor.id, { dryRun: true });
    return NextResponse.json({ summary });
  } catch (error) {
    if (error instanceof PurgeRefusedError) return NextResponse.json({ error: error.message }, { status: 400 });
    return errorResponse(error);
  }
}

const confirmSchema = z.object({ confirmEmail: z.string().trim().min(3) });

/** Permanently deletes the account and its data. Requires typing the account's email. */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const actor = await requirePermission("users.delete");
    const { id } = await params;
    const { confirmEmail } = confirmSchema.parse(await request.json());

    const preview = await purgeUser(id, actor.id, { dryRun: true });
    if (preview.user.email.toLowerCase() !== confirmEmail.toLowerCase()) {
      return NextResponse.json({ error: "The email you typed doesn't match this account." }, { status: 400 });
    }

    const summary = await purgeUser(id, actor.id, { dryRun: false });
    await recordAuditLog({
      actorId: actor.id,
      action: "USER_PURGED",
      resourceType: "User",
      resourceId: id,
      metadata: { name: summary.user.name, email: summary.user.email, role: summary.user.role, removed: summary.removed, reassignedToActor: summary.reassignedToYou },
    });
    return NextResponse.json({ summary });
  } catch (error) {
    if (error instanceof PurgeRefusedError) return NextResponse.json({ error: error.message }, { status: 400 });
    return errorResponse(error);
  }
}
