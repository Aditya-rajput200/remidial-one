import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { updateQuery } from "@/lib/students/queries";
import { updateQuerySchema } from "@/lib/validation/queries";

// Support staff (support.manage) and the student-side coordinators
// (students.assign — counsellors) can work a query; the student's own
// counsellor is who gets notified when one is raised.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser();
    const [support, coordinator] = await Promise.all([
      userHasPermission(actor, "support.manage"),
      userHasPermission(actor, "students.assign"),
    ]);
    if (!support && !coordinator) throw new ForbiddenError();
    const { id } = await params;
    const body = updateQuerySchema.parse(await request.json());
    // "me" = take it yourself; any other assignee must be staff who can work queries.
    if (body.assignedToId === "me") body.assignedToId = actor.id;
    else if (body.assignedToId) {
      const assignee = await prisma.user.findUnique({ where: { id: body.assignedToId }, select: { id: true, role: true } });
      if (!assignee || !((await userHasPermission(assignee, "support.manage")) || (await userHasPermission(assignee, "students.assign")))) {
        throw new ForbiddenError("That person can't handle student queries.");
      }
    }
    await updateQuery(actor, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
