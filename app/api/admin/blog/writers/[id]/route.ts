import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { createNotification } from "@/lib/notifications/create";
import { writerReviewSchema } from "@/lib/validation/writer";

/**
 * Editor decisions on a writer application. Approving is a publishing-trust
 * decision, so it needs cms.publish (SUPER_ADMIN / CONTENT_MANAGER by default).
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const editor = await requirePermission("cms.publish");
    const { id } = await params;
    const body = writerReviewSchema.parse(await request.json());

    const existing = await prisma.writerProfile.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Writer not found" }, { status: 404 });

    const now = new Date();
    const reviewed = { reviewedById: editor.id, reviewedAt: now };

    let data;
    let notice: { title: string; body: string; linkUrl: string } | null = null;
    switch (body.action) {
      case "approve":
        data = { ...reviewed, status: "APPROVED" as const, reviewNote: null, trusted: body.trusted ?? existing.trusted };
        notice = {
          title: "You're approved to write for Remedial One",
          body: "Your writer account is active. Open the writer studio to start your first post.",
          linkUrl: "/write/dashboard",
        };
        break;
      case "reject":
        data = { ...reviewed, status: "REJECTED" as const, reviewNote: body.reason };
        notice = {
          title: "Update on your writer application",
          body: `We can't approve your application yet: ${body.reason} You can update it and apply again.`,
          linkUrl: "/write/apply",
        };
        break;
      case "suspend":
        data = { ...reviewed, status: "SUSPENDED" as const, reviewNote: body.reason };
        notice = { title: "Your writer account is suspended", body: body.reason, linkUrl: "/write" };
        break;
      case "reinstate":
        data = { ...reviewed, status: "APPROVED" as const, reviewNote: null };
        notice = { title: "Your writer account is active again", body: "Welcome back.", linkUrl: "/write/dashboard" };
        break;
      case "set_trusted":
        data = { trusted: body.trusted };
        break;
    }

    const writer = await prisma.writerProfile.update({ where: { id }, data });

    await recordAuditLog({
      actorId: editor.id,
      action: `WRITER_${body.action.toUpperCase()}`,
      resourceType: "WriterProfile",
      resourceId: id,
      metadata: { from: existing.status, to: writer.status, trusted: writer.trusted },
    });
    if (notice) {
      await createNotification({ userId: writer.userId, type: "GENERAL", ...notice, email: true });
    }

    return NextResponse.json({ writer });
  } catch (error) {
    return errorResponse(error);
  }
}
