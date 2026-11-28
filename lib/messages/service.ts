import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { createNotification } from "@/lib/notifications/create";
import type { MessageDto, ThreadDetailDto, ThreadSummaryDto } from "@/lib/messages/dto";
import type { User } from "@/lib/generated/prisma/client";

/**
 * Student <-> teacher messaging.
 *
 * Who may talk to whom is never taken from the request: it is derived from
 * the real assignment graph — a StudentSubjectRequirement whose
 * assignedMentorId is this mentor, or a Booking between the two. So a
 * student can only ever reach a teacher the counsellor actually assigned
 * them, and a teacher only their own students (the brief's "teachers must
 * not gain access to students who are not assigned to them").
 *
 * Threads are addressed by *counterpart profile id*, not by thread id: an
 * assigned pair that has never spoken has no MessageThread row yet, and the
 * inbox still has to show it. The row is created on the first send.
 */

type Viewer =
  | { kind: "student"; profileId: string; userId: string }
  | { kind: "mentor"; profileId: string; userId: string };

/** Resolves the caller to a student or mentor profile; other roles have no inbox. */
export async function resolveViewer(user: Pick<User, "id" | "role">): Promise<Viewer> {
  if (user.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!profile) throw new ForbiddenError("No student profile for this account");
    return { kind: "student", profileId: profile.id, userId: user.id };
  }
  if (user.role === "MENTOR") {
    const profile = await prisma.mentorProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!profile) throw new ForbiddenError("No mentor profile for this account");
    return { kind: "mentor", profileId: profile.id, userId: user.id };
  }
  throw new ForbiddenError("Only students and teachers have messages");
}

/**
 * Every counterpart the viewer is allowed to message, with the subject that
 * links them. Union of assigned subject requirements and bookings — a
 * cancelled booking still counts, so a conversation doesn't vanish when a
 * class is called off.
 */
async function listLinkedCounterparts(
  viewer: Viewer,
): Promise<Map<string, { name: string; avatarUrl: string | null; subjectName: string | null }>> {
  const byId = new Map<string, { name: string; avatarUrl: string | null; subjectName: string | null }>();

  if (viewer.kind === "student") {
    const [requirements, bookings] = await Promise.all([
      prisma.studentSubjectRequirement.findMany({
        where: { studentId: viewer.profileId, assignedMentorId: { not: null } },
        select: {
          subject: { select: { name: true } },
          assignedMentor: { select: { id: true, user: { select: { name: true, avatarUrl: true } } } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.booking.findMany({
        where: { studentId: viewer.profileId },
        select: {
          subject: { select: { name: true } },
          mentor: { select: { id: true, user: { select: { name: true, avatarUrl: true } } } },
        },
        orderBy: { scheduledAt: "desc" },
      }),
    ]);

    for (const requirement of requirements) {
      const mentor = requirement.assignedMentor;
      if (!mentor) continue;
      if (!byId.has(mentor.id)) {
        byId.set(mentor.id, {
          name: mentor.user.name,
          avatarUrl: mentor.user.avatarUrl,
          subjectName: requirement.subject.name,
        });
      }
    }
    for (const booking of bookings) {
      if (!byId.has(booking.mentor.id)) {
        byId.set(booking.mentor.id, {
          name: booking.mentor.user.name,
          avatarUrl: booking.mentor.user.avatarUrl,
          subjectName: booking.subject.name,
        });
      }
    }
    return byId;
  }

  const [requirements, bookings] = await Promise.all([
    prisma.studentSubjectRequirement.findMany({
      where: { assignedMentorId: viewer.profileId },
      select: {
        subject: { select: { name: true } },
        student: { select: { id: true, user: { select: { name: true, avatarUrl: true } } } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.booking.findMany({
      where: { mentorId: viewer.profileId },
      select: {
        subject: { select: { name: true } },
        student: { select: { id: true, user: { select: { name: true, avatarUrl: true } } } },
      },
      orderBy: { scheduledAt: "desc" },
    }),
  ]);

  for (const requirement of requirements) {
    if (!byId.has(requirement.student.id)) {
      byId.set(requirement.student.id, {
        name: requirement.student.user.name,
        avatarUrl: requirement.student.user.avatarUrl,
        subjectName: requirement.subject.name,
      });
    }
  }
  for (const booking of bookings) {
    if (!byId.has(booking.student.id)) {
      byId.set(booking.student.id, {
        name: booking.student.user.name,
        avatarUrl: booking.student.user.avatarUrl,
        subjectName: booking.subject.name,
      });
    }
  }
  return byId;
}

function threadKey(viewer: Viewer, counterpartId: string) {
  return viewer.kind === "student"
    ? { studentId: viewer.profileId, mentorId: counterpartId }
    : { studentId: counterpartId, mentorId: viewer.profileId };
}

/** The inbox: linked counterparts, newest conversation first, unread counts included. */
export async function listThreads(viewer: Viewer): Promise<ThreadSummaryDto[]> {
  const linked = await listLinkedCounterparts(viewer);
  if (linked.size === 0) return [];

  const counterpartIds = [...linked.keys()];
  const threads = await prisma.messageThread.findMany({
    where:
      viewer.kind === "student"
        ? { studentId: viewer.profileId, mentorId: { in: counterpartIds } }
        : { mentorId: viewer.profileId, studentId: { in: counterpartIds } },
    select: {
      id: true,
      studentId: true,
      mentorId: true,
      lastMessageAt: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { body: true, createdAt: true, senderId: true },
      },
      _count: {
        select: { messages: { where: { readAt: null, senderId: { not: viewer.userId } } } },
      },
    },
  });

  const threadByCounterpart = new Map(
    threads.map((thread) => [viewer.kind === "student" ? thread.mentorId : thread.studentId, thread]),
  );

  const summaries = counterpartIds.map((counterpartId) => {
    const info = linked.get(counterpartId)!;
    const thread = threadByCounterpart.get(counterpartId);
    const latest = thread?.messages[0];

    const summary: ThreadSummaryDto = {
      counterpartId,
      counterpartName: info.name,
      counterpartAvatarUrl: info.avatarUrl,
      subjectName: info.subjectName,
      lastMessage: latest
        ? { body: latest.body, createdAt: latest.createdAt.toISOString(), fromSelf: latest.senderId === viewer.userId }
        : null,
      unreadCount: thread?._count.messages ?? 0,
    };
    // Pairs that have never spoken sort last, not to 1970.
    return { summary, sortAt: latest ? latest.createdAt.getTime() : 0 };
  });

  summaries.sort((a, b) => b.sortAt - a.sortAt);
  return summaries.map((entry) => entry.summary);
}

/**
 * One conversation. Marks the counterpart's unread messages as read as a
 * side effect of opening it — the same thing the UI means by "opened".
 */
export async function loadThread(viewer: Viewer, counterpartId: string): Promise<ThreadDetailDto> {
  const linked = await listLinkedCounterparts(viewer);
  const info = linked.get(counterpartId);
  // Same error whether the counterpart doesn't exist or just isn't assigned
  // to this viewer — never confirm the existence of someone else's pairing.
  if (!info) throw new ForbiddenError("Conversation not found");

  const thread = await prisma.messageThread.findUnique({
    where: { studentId_mentorId: threadKey(viewer, counterpartId) },
    select: {
      id: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          body: true,
          createdAt: true,
          readAt: true,
          senderId: true,
          sender: { select: { name: true } },
        },
      },
    },
  });

  if (thread) {
    await prisma.message.updateMany({
      where: { threadId: thread.id, senderId: { not: viewer.userId }, readAt: null },
      data: { readAt: new Date() },
    });
  }

  const messages: MessageDto[] = (thread?.messages ?? []).map((message) => ({
    id: message.id,
    body: message.body,
    createdAt: message.createdAt.toISOString(),
    fromSelf: message.senderId === viewer.userId,
    senderName: message.sender.name,
    readAt: message.readAt ? message.readAt.toISOString() : null,
  }));

  return {
    counterpartId,
    counterpartName: info.name,
    counterpartAvatarUrl: info.avatarUrl,
    subjectName: info.subjectName,
    messages,
  };
}

/** Sends a message, creating the thread on first contact. */
export async function sendMessage(viewer: Viewer, counterpartId: string, body: string): Promise<MessageDto> {
  const linked = await listLinkedCounterparts(viewer);
  const info = linked.get(counterpartId);
  if (!info) throw new ForbiddenError("Conversation not found");

  const key = threadKey(viewer, counterpartId);
  const now = new Date();

  const subject = info.subjectName
    ? await prisma.subject.findFirst({ where: { name: info.subjectName }, select: { id: true } })
    : null;

  const message = await prisma.$transaction(async (tx) => {
    const thread = await tx.messageThread.upsert({
      where: { studentId_mentorId: key },
      update: { lastMessageAt: now },
      create: { ...key, subjectId: subject?.id ?? null, lastMessageAt: now },
      select: { id: true },
    });

    return tx.message.create({
      data: { threadId: thread.id, senderId: viewer.userId, body },
      select: { id: true, body: true, createdAt: true, readAt: true, sender: { select: { name: true } } },
    });
  });

  // Best-effort, outside the transaction: a notification must never roll back
  // a delivered message (same rule as lib/notifications/create.ts).
  const recipientUserId = await resolveCounterpartUserId(viewer, counterpartId);
  if (recipientUserId) {
    await createNotification({
      userId: recipientUserId,
      type: "NEW_MESSAGE",
      title: `New message from ${message.sender.name}`,
      body: body.length > 140 ? `${body.slice(0, 137)}…` : body,
      linkUrl: viewer.kind === "student" ? "/mentor/messages" : "/student/messages",
    });
  }

  return {
    id: message.id,
    body: message.body,
    createdAt: message.createdAt.toISOString(),
    fromSelf: true,
    senderName: message.sender.name,
    readAt: message.readAt ? message.readAt.toISOString() : null,
  };
}

async function resolveCounterpartUserId(viewer: Viewer, counterpartId: string): Promise<string | null> {
  if (viewer.kind === "student") {
    const mentor = await prisma.mentorProfile.findUnique({ where: { id: counterpartId }, select: { userId: true } });
    return mentor?.userId ?? null;
  }
  const student = await prisma.studentProfile.findUnique({ where: { id: counterpartId }, select: { userId: true } });
  return student?.userId ?? null;
}
