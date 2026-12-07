import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { commAccess, requireCommRead } from "@/lib/communication/access.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { CommunicationError, commErrorResponse } from "@/lib/communication/errors";
import { suppressEmail } from "@/lib/communication/suppression.server";

async function requireManage() {
  const a = await commAccess();
  if (!a.canAllCampaigns) throw new ForbiddenError("Missing permission: communication.campaigns");
  return a;
}

/** Suppression list (unsubscribes, bounces, complaints, manual). ?q= */
export async function GET(request: NextRequest) {
  try {
    await requireCommRead();
    const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase();
    const [rows, byReason] = await Promise.all([
      prisma.emailUnsubscribe.findMany({ where: q ? { email: { contains: q } } : {}, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.emailUnsubscribe.groupBy({ by: ["reason"], _count: true }),
    ]);
    return NextResponse.json({ suppressions: rows, byReason: Object.fromEntries(byReason.map((r) => [r.reason, r._count])) });
  } catch (error) {
    return commErrorResponse(error);
  }
}

const addSchema = z.object({ email: z.string().trim().email(), scope: z.enum(["MARKETING", "ALL"]).default("ALL"), note: z.string().max(300).optional() });

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireManage();
    const body = addSchema.parse(await request.json());
    await suppressEmail({ email: body.email, scope: body.scope, reason: "MANUAL", source: "admin", note: body.note, actorId: user.id });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_SUPPRESSION_ADDED", resourceType: "EmailUnsubscribe", metadata: { email: body.email.toLowerCase(), scope: body.scope } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return commErrorResponse(error);
  }
}

/** ?email= — re-subscribe. Hard bounces/complaints need an explicit reason. */
export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireManage();
    const email = request.nextUrl.searchParams.get("email")?.trim().toLowerCase();
    if (!email) throw new CommunicationError("Which address?");
    const row = await prisma.emailUnsubscribe.findUnique({ where: { email } });
    if (!row) throw new CommunicationError("Not on the suppression list.", 404);
    await prisma.emailUnsubscribe.delete({ where: { email } });
    await recordAuditLog({ actorId: user.id, action: "EMAIL_SUPPRESSION_REMOVED", resourceType: "EmailUnsubscribe", metadata: { email, reason: row.reason, scope: row.scope } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return commErrorResponse(error);
  }
}
