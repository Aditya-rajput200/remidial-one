import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

export const demoSelect = {
  id: true,
  demoNumber: true,
  status: true,
  scheduledAt: true,
  durationMinutes: true,
  mode: true,
  meetingUrl: true,
  instructions: true,
  gradeLabel: true,
  createdAt: true,
  completedAt: true,
  cancelReason: true,
  counselorFeedback: true,
  teacherFeedback: true,
  teacherRating: true,
  familyFeedback: true,
  familyRating: true,
  nextAction: true,
  rescheduledFromId: true,
  mentor: { select: { id: true, user: { select: { name: true } } } },
  subject: { select: { id: true, name: true } },
  bookedBy: { select: { name: true } },
  lead: {
    select: {
      id: true,
      leadNumber: true,
      studentName: true,
      parentName: true,
      phone: true,
      email: true,
      stage: true,
      assignedCounselor: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.DemoClassSelect;

export type DemoView = "upcoming" | "past" | "completed" | "cancelled" | "rescheduled" | "all";

export async function listDemos(f: {
  view: DemoView;
  q?: string;
  mentorId?: string;
  counselor?: string;
  viewerId: string;
  limit: number;
  offset: number;
}) {
  const now = new Date();
  const and: Prisma.DemoClassWhereInput[] = [];
  switch (f.view) {
    case "upcoming":
      and.push({ status: "SCHEDULED", scheduledAt: { gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) } });
      break;
    case "past":
      // Held but not yet marked — the counsellor's to-do list.
      and.push({ status: "SCHEDULED", scheduledAt: { lt: now } });
      break;
    case "completed":
      and.push({ status: { in: ["COMPLETED", "NO_SHOW"] } });
      break;
    case "cancelled":
      and.push({ status: "CANCELLED" });
      break;
    case "rescheduled":
      and.push({ status: "RESCHEDULED" });
      break;
    default:
      break;
  }
  if (f.mentorId) and.push({ mentorId: f.mentorId });
  if (f.counselor === "mine") and.push({ lead: { assignedCounselorId: f.viewerId } });
  else if (f.counselor) and.push({ lead: { assignedCounselorId: f.counselor } });
  if (f.q) {
    and.push({
      OR: [
        { lead: { studentName: { contains: f.q, mode: "insensitive" } } },
        { lead: { parentName: { contains: f.q, mode: "insensitive" } } },
        { mentor: { user: { name: { contains: f.q, mode: "insensitive" } } } },
        { subject: { name: { contains: f.q, mode: "insensitive" } } },
      ],
    });
  }
  const where: Prisma.DemoClassWhereInput = and.length ? { AND: and } : {};
  const ascending = f.view === "upcoming";
  const [demos, total] = await prisma.$transaction([
    prisma.demoClass.findMany({
      where,
      select: demoSelect,
      orderBy: { scheduledAt: ascending ? "asc" : "desc" },
      take: f.limit,
      skip: f.offset,
    }),
    prisma.demoClass.count({ where }),
  ]);
  return { demos: await withEmailState(demos), total };
}

/** Attaches failed confirmation emails (for the retry button) in one query. */
export async function withEmailState<T extends { id: string }>(demos: T[]) {
  if (demos.length === 0) return demos.map((d) => ({ ...d, failedEmails: [] as { id: string; toEmail: string }[] }));
  const logs = await prisma.emailDeliveryLog.findMany({
    where: { entityType: "DemoClass", entityId: { in: demos.map((d) => d.id) }, status: "FAILED" },
    select: { id: true, entityId: true, toEmail: true },
  });
  return demos.map((d) => ({
    ...d,
    failedEmails: logs.filter((l) => l.entityId === d.id).map(({ id, toEmail }) => ({ id, toEmail })),
  }));
}
