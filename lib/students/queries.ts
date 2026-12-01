import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification, notifyPermissionHolders } from "@/lib/notifications/create";
import { sendOwnerAlert } from "@/lib/notifications/ownerAlerts";
import { ownerAlertEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/email/app-url";
import { LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Student queries ("I need another class", "change my timing" …). Raised by a
 * student for themselves or by an approved parent for their child; handled by
 * staff with support.manage. Lifecycle: OPEN → IN_PROGRESS → RESOLVED, every
 * change kept in StudentQueryEvent.
 */

export const QUERY_CATEGORY_LABEL = {
  DOUBT: "Doubt in a topic",
  EXTRA_CLASS: "Need another class",
  TIMING_CHANGE: "Change class timing",
  TEACHER_CHANGE: "Change teacher",
  TEST_HELP: "Help with a test",
  PAYMENT: "Payment question",
  OTHER: "Something else",
} as const;
export type QueryCategory = keyof typeof QUERY_CATEGORY_LABEL;

/** The student profiles a user may raise/read queries for. */
export async function queryableStudentIds(user: { id: string; role: string }): Promise<string[]> {
  if (user.role === "STUDENT") {
    const p = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    return p ? [p.id] : [];
  }
  if (user.role === "PARENT") {
    const links = await prisma.parentChildLink.findMany({
      where: { status: "APPROVED", parent: { userId: user.id } },
      select: { studentId: true },
    });
    return links.map((l) => l.studentId);
  }
  return [];
}

export const queryListSelect = {
  id: true,
  queryNumber: true,
  category: true,
  description: true,
  priority: true,
  status: true,
  resolutionNotes: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  subject: { select: { id: true, name: true } },
  student: { select: { id: true, user: { select: { name: true } } } },
  raisedBy: { select: { name: true, role: true } },
  assignedTo: { select: { id: true, name: true } },
} satisfies Prisma.StudentQuerySelect;

export async function raiseQuery(
  user: { id: string; role: string },
  input: { studentId?: string; subjectId?: string | null; category: QueryCategory; description: string; priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT" },
) {
  const allowed = await queryableStudentIds(user);
  const studentId = input.studentId ?? (allowed.length === 1 ? allowed[0] : undefined);
  // Never trust a studentId from the client: it must be one of this user's.
  if (!studentId || !allowed.includes(studentId)) throw new LeadNotFoundError("Student not found");

  const query = await prisma.studentQuery.create({
    data: {
      studentId,
      raisedById: user.id,
      subjectId: input.subjectId ?? null,
      category: input.category,
      description: input.description,
      priority: input.priority ?? "MEDIUM",
      events: { create: { actorId: user.id, toStatus: "OPEN", note: "Raised" } },
    },
    select: { id: true, queryNumber: true, student: { select: { assignedCounsellorId: true, user: { select: { name: true } } } } },
  });

  await recordAuditLog({
    actorId: user.id,
    action: AUDIT_ACTIONS.STUDENT_QUERY_RAISED,
    resourceType: "StudentQuery",
    resourceId: query.id,
    metadata: { category: input.category },
  });
  const title = `New query from ${query.student.user.name}: ${QUERY_CATEGORY_LABEL[input.category]}`;
  // The student's own counsellor first; otherwise everyone who handles queries.
  if (query.student.assignedCounsellorId) {
    await createNotification({ userId: query.student.assignedCounsellorId, type: "STUDENT_QUERY", title, linkUrl: "/admin/queries" });
  } else {
    await notifyPermissionHolders("support.manage", { type: "STUDENT_QUERY", title, linkUrl: "/admin/queries" });
  }
  await sendOwnerAlert(
    "STUDENT_QUERY",
    ownerAlertEmail({
      title,
      intro: "A new query was raised from the student dashboard.",
      actionLabel: "Open queries",
      actionUrl: appUrl("/admin/queries"),
    }),
  );
  return query;
}

export async function updateQuery(
  actor: { id: string },
  queryId: string,
  input: {
    status?: "OPEN" | "IN_PROGRESS" | "RESOLVED";
    assignedToId?: string | null;
    priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    resolutionNotes?: string | null;
    note?: string;
  },
) {
  const existing = await prisma.studentQuery.findUnique({
    where: { id: queryId },
    select: { status: true, raisedById: true, category: true, raisedBy: { select: { role: true } } },
  });
  if (!existing) throw new LeadNotFoundError("Query not found");
  if (input.status === "RESOLVED" && !(input.resolutionNotes ?? "").trim()) {
    throw new LeadValidationError("Add resolution notes before resolving — the student sees them.");
  }
  const statusChanged = input.status && input.status !== existing.status;

  await prisma.$transaction(async (tx) => {
    await tx.studentQuery.update({
      where: { id: queryId },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
        ...(input.priority ? { priority: input.priority } : {}),
        ...(input.resolutionNotes !== undefined ? { resolutionNotes: input.resolutionNotes } : {}),
        ...(input.status === "RESOLVED" ? { resolvedAt: new Date() } : input.status ? { resolvedAt: null } : {}),
      },
    });
    if (statusChanged || input.note) {
      await tx.studentQueryEvent.create({
        data: {
          queryId,
          actorId: actor.id,
          fromStatus: statusChanged ? existing.status : null,
          toStatus: statusChanged ? input.status : null,
          note: input.note ?? (input.status === "RESOLVED" ? input.resolutionNotes : null) ?? null,
        },
      });
    }
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.STUDENT_QUERY_UPDATED,
    resourceType: "StudentQuery",
    resourceId: queryId,
    metadata: { ...input },
  });
  if (statusChanged) {
    await createNotification({
      userId: existing.raisedById,
      type: "STUDENT_QUERY_UPDATED",
      title: input.status === "RESOLVED" ? "Your query has been resolved" : "Your query is being looked at",
      body: QUERY_CATEGORY_LABEL[existing.category as QueryCategory],
      linkUrl: existing.raisedBy.role === "PARENT" ? "/parent/queries" : "/student/queries",
      email: input.status === "RESOLVED",
    });
  }
}
