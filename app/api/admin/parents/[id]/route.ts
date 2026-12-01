import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requirePermission("students.read");
    const { id } = await params;
    const parent = await prisma.parentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        phone: true,
        whatsapp: true,
        city: true,
        country: true,
        communicationPreference: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, status: true, createdAt: true } },
        children: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            student: {
              select: {
                id: true,
                grade: true,
                board: true,
                user: { select: { name: true, status: true } },
                requirements: { where: { status: "ACTIVE" }, select: { subject: { select: { name: true } }, assignedMentor: { select: { user: { select: { name: true } } } } } },
              },
            },
          },
        },
      },
    });
    if (!parent) return NextResponse.json({ error: "Parent not found" }, { status: 404 });

    const canPayments = await userHasPermission(viewer, "payments.read");
    const [payments, notifications, queries] = await Promise.all([
      canPayments
        ? prisma.payment.findMany({
            where: { payerUserId: parent.user.id },
            orderBy: { createdAt: "desc" },
            take: 30,
            select: { id: true, amountMinor: true, currency: true, status: true, createdAt: true, studentPackage: { select: { name: true, student: { select: { user: { select: { name: true } } } } } } },
          })
        : Promise.resolve(null),
      // Communication history: what the platform has told this parent.
      prisma.notification.findMany({
        where: { userId: parent.user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: { id: true, type: true, title: true, createdAt: true, readAt: true },
      }),
      prisma.studentQuery.findMany({
        where: { raisedById: parent.user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, queryNumber: true, category: true, status: true, createdAt: true },
      }),
    ]);
    return NextResponse.json({ parent, payments, notifications, queries, can: { payments: canPayments, edit: await userHasPermission(viewer, "students.manage") } });
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({
  phone: z.string().trim().max(30).nullable().optional(),
  whatsapp: z.string().trim().max(30).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  country: z.string().trim().max(80).nullable().optional(),
  communicationPreference: z.enum(["CALL", "WHATSAPP", "EMAIL"]).nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("students.manage");
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    await prisma.parentProfile.update({ where: { id }, data: body });
    await recordAuditLog({ actorId: actor.id, action: "PARENT_PROFILE_UPDATED", resourceType: "ParentProfile", resourceId: id, metadata: { fields: Object.keys(body) } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
