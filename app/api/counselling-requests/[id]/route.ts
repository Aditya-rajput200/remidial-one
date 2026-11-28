import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { updateLeadStatusSchema } from "@/lib/validation/leads";

const detailInclude = {
  activities: { orderBy: { createdAt: "desc" }, include: { author: { select: { name: true } } } },
} as const;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("support.read");
    const { id } = await params;
    const request_ = await prisma.counsellingRequest.findUnique({ where: { id }, include: detailInclude });
    if (!request_) return NextResponse.json({ error: "Counselling request not found" }, { status: 404 });
    return NextResponse.json({ request: request_ });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("support.manage");
    const { id } = await params;
    const body = updateLeadStatusSchema.parse(await request.json());

    const existing = await prisma.counsellingRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Counselling request not found" }, { status: 404 });
    }

    const updated = await prisma.counsellingRequest.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.internalNotes !== undefined ? { internalNotes: body.internalNotes } : {}),
        // First time this request moves to CONTACTED, stamp when — doesn't
        // move again if an admin later flips it back and forth.
        ...(body.status === "CONTACTED" && !existing.contactedAt ? { contactedAt: new Date() } : {}),
      },
      include: detailInclude,
    });

    await recordAuditLog({
      actorId: admin.id,
      action: "ADMIN_COUNSELLING_REQUEST_UPDATED",
      resourceType: "CounsellingRequest",
      resourceId: id,
      metadata: { status: body.status, notesChanged: body.internalNotes !== undefined },
    });

    return NextResponse.json({ request: updated });
  } catch (error) {
    return errorResponse(error);
  }
}

// Hard-deletes a counselling request; its activity log cascades. A student
// already converted from this request keeps their account (no FK back here).
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("support.manage");
    const { id } = await params;

    const existing = await prisma.counsellingRequest.findUnique({
      where: { id },
      select: { studentName: true, parentName: true, email: true, phone: true, status: true },
    });
    if (!existing) return NextResponse.json({ error: "Counselling request not found" }, { status: 404 });

    await prisma.counsellingRequest.delete({ where: { id } });

    await recordAuditLog({
      actorId: admin.id,
      action: "ADMIN_COUNSELLING_REQUEST_DELETED",
      resourceType: "CounsellingRequest",
      resourceId: id,
      metadata: existing,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
