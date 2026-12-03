import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { classReportEmail } from "@/lib/email/templates";
import { SchedulingValidationError } from "@/lib/classes/errors";
import { refreshPackageStatus } from "@/lib/payments/balance";
import { syncBookingConsumption, type SyncOutcome } from "@/lib/billing/ledger";
import { billingStorageReady, getBillingPolicy } from "@/lib/billing/settings";
import { reportCreditShortfall } from "@/lib/billing/completion";
import { PLATFORM_TIMEZONE, formatClassTime } from "@/lib/time/platform";
import type { ClassReportInput, HomeworkAction } from "@/lib/validation/reports";
import type { User } from "@/lib/generated/prisma/client";

/**
 * The teacher's record of a class (docs/enhancement-audit-and-plan.md Phase 8).
 *
 * Filing the report is what completes the class: attendance PRESENT/LATE marks
 * the booking COMPLETED, ABSENT marks it NO_SHOW. That's the brief's rule that
 * a class never counts as completed until the teacher records it, and it's the
 * single source the progress report is built from.
 *
 * Who sees what:
 *  - the assigned teacher writes it, and only for their own class;
 *  - the student and their approved parents read it;
 *  - staff with `bookings.read` read it.
 * Every denial looks like "not found", so this never confirms someone else's class.
 */

export type Viewer = Pick<User, "id" | "role">;

const recordSelect = {
  id: true,
  status: true,
  scheduledAt: true,
  durationMinutes: true,
  gradeLabel: true,
  plannedTopic: true,
  mentorRating: true,
  completedAt: true,
  actualStartedAt: true,
  actualEndedAt: true,
  subject: { select: { id: true, name: true } },
  mentor: { select: { id: true, userId: true, user: { select: { name: true } } } },
  student: {
    select: {
      id: true,
      userId: true,
      user: { select: { name: true } },
      parentLinks: { where: { status: "APPROVED" }, select: { parent: { select: { userId: true } } } },
    },
  },
  report: {
    select: {
      attendance: true,
      topicsCovered: true,
      summary: true,
      understanding: true,
      participation: true,
      strengths: true,
      improvements: true,
      remarks: true,
      submittedAt: true,
      updatedAt: true,
      submittedBy: { select: { name: true } },
    },
  },
  homework: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      instructions: true,
      dueAt: true,
      status: true,
      submissionNote: true,
      submittedAt: true,
      feedback: true,
      reviewedAt: true,
    },
  },
  notes: {
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, fileUrl: true, fileName: true, fileSize: true, createdAt: true },
  },
} as const;

type LoadedRecord = NonNullable<Awaited<ReturnType<typeof findRecord>>>;

function findRecord(bookingId: string) {
  return prisma.booking.findUnique({ where: { id: bookingId }, select: recordSelect });
}

type Role = "teacher" | "student" | "parent" | "staff";

async function roleFor(viewer: Viewer, record: LoadedRecord): Promise<Role> {
  if (record.mentor.userId === viewer.id) return "teacher";
  if (record.student.userId === viewer.id) return "student";
  if (record.student.parentLinks.some((link) => link.parent.userId === viewer.id)) return "parent";
  if (await userHasPermission(viewer, "bookings.read")) return "staff";
  throw new ForbiddenError("Class not found");
}

/** A class's full record — header, report, homework, shared notes. */
export async function loadClassRecord(viewer: Viewer, bookingId: string) {
  const record = await findRecord(bookingId);
  if (!record) throw new ForbiddenError("Class not found");
  const role = await roleFor(viewer, record);

  return {
    viewerRole: role,
    // The business clock the class's times are shown on (see lib/time/platform.ts).
    timezone: PLATFORM_TIMEZONE,
    canEdit: role === "teacher" && isReportable(record.status),
    booking: {
      id: record.id,
      status: record.status,
      scheduledAt: record.scheduledAt.toISOString(),
      durationMinutes: record.durationMinutes,
      gradeLabel: record.gradeLabel,
      plannedTopic: record.plannedTopic,
      score: record.mentorRating,
      completedAt: record.completedAt?.toISOString() ?? null,
      actualStartedAt: record.actualStartedAt?.toISOString() ?? null,
      actualEndedAt: record.actualEndedAt?.toISOString() ?? null,
      subject: record.subject,
      mentorName: record.mentor.user.name,
      studentId: record.student.id,
      studentName: record.student.user.name,
    },
    report: record.report
      ? {
          ...record.report,
          submittedAt: record.report.submittedAt.toISOString(),
          updatedAt: record.report.updatedAt.toISOString(),
          submittedByName: record.report.submittedBy?.name ?? null,
        }
      : null,
    homework: record.homework.map((item) => ({
      ...item,
      dueAt: item.dueAt?.toISOString() ?? null,
      submittedAt: item.submittedAt?.toISOString() ?? null,
      reviewedAt: item.reviewedAt?.toISOString() ?? null,
    })),
    notes: record.notes.map((note) => ({ ...note, createdAt: note.createdAt.toISOString() })),
  };
}

export type ClassRecord = Awaited<ReturnType<typeof loadClassRecord>>;

function isReportable(status: string) {
  // A class that was cancelled or moved never happened at this slot.
  return status !== "CANCELLED" && status !== "RESCHEDULED";
}

/**
 * Files (or edits) the report. First filing completes the class and tells the
 * family; later edits are audited but send nothing, so a teacher fixing a typo
 * doesn't re-email every parent. Homework added in an edit is still announced.
 */
export async function submitClassReport(viewer: Viewer, bookingId: string, input: ClassReportInput) {
  const record = await findRecord(bookingId);
  if (!record) throw new ForbiddenError("Class not found");
  if (record.mentor.userId !== viewer.id) {
    // Students, parents and staff may read the report; only the class's own
    // teacher writes it.
    throw new ForbiddenError("Class not found");
  }
  if (!isReportable(record.status)) {
    throw new SchedulingValidationError(`This class was ${record.status.toLowerCase()}, so there's nothing to report.`);
  }
  if (record.scheduledAt.getTime() > Date.now()) {
    throw new SchedulingValidationError("You can file the report once the class has started.");
  }

  const isFirstFiling = !record.report;
  const now = new Date();
  const finalStatus = input.attendance === "ABSENT" ? "NO_SHOW" : "COMPLETED";
  // Read outside the transaction: a missing billing table must never abort a
  // teacher's report (see billingStorageReady).
  const ledgerReady = await billingStorageReady();
  const billingPolicy = ledgerReady ? await getBillingPolicy() : null;
  let creditOutcome: SyncOutcome | null = null;

  const createdHomework = await prisma.$transaction(async (tx) => {
    const reportData = {
      attendance: input.attendance,
      topicsCovered: input.topicsCovered,
      summary: input.summary ?? null,
      understanding: input.understanding ?? null,
      participation: input.participation ?? null,
      strengths: input.strengths ?? null,
      improvements: input.improvements ?? null,
      remarks: input.remarks ?? null,
    };

    await tx.classReport.upsert({
      where: { bookingId },
      update: reportData,
      create: { ...reportData, bookingId, submittedById: viewer.id, submittedAt: now },
    });

    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: finalStatus,
        // The first filing is when the class was recorded complete; an edit
        // that flips PRESENT<->ABSENT must not move that moment.
        ...(record.completedAt ? {} : { completedAt: now }),
        ...(input.score !== undefined ? { mentorRating: input.score, ratedAt: now } : {}),
      },
    });

    // Credit deduction + teacher earning, in THIS transaction: the class can't
    // be recorded complete without its ledger rows, or vice versa. Idempotent,
    // so re-filing or editing the report never deducts twice.
    if (billingPolicy) creditOutcome = await syncBookingConsumption(tx, bookingId, billingPolicy, viewer.id);

    if (input.homework.length === 0) return [];
    return tx.homework.createManyAndReturn({
      data: input.homework.map((item) => ({
        bookingId,
        title: item.title,
        instructions: item.instructions,
        dueAt: item.dueAt,
        createdById: viewer.id,
      })),
      select: { id: true, title: true, dueAt: true },
    });
  }, { timeout: 20_000 });

  await recordAuditLog({
    actorId: viewer.id,
    action: isFirstFiling ? AUDIT_ACTIONS.CLASS_REPORT_SUBMITTED : AUDIT_ACTIONS.CLASS_REPORT_UPDATED,
    resourceType: "Booking",
    resourceId: bookingId,
    metadata: {
      attendance: input.attendance,
      status: finalStatus,
      topicsCovered: input.topicsCovered.length,
      score: input.score ?? null,
      homeworkAdded: createdHomework.length,
    },
  });
  if (createdHomework.length > 0) {
    await recordAuditLog({
      actorId: viewer.id,
      action: AUDIT_ACTIONS.HOMEWORK_ASSIGNED,
      resourceType: "Booking",
      resourceId: bookingId,
      metadata: { homeworkIds: createdHomework.map((item) => item.id) },
    });
  }

  if (creditOutcome) await reportCreditShortfall(bookingId, creditOutcome);

  // NO_SHOW and COMPLETED both consume the class, but recompute anyway so the
  // package status never goes stale.
  const pkg = await prisma.booking.findUnique({ where: { id: bookingId }, select: { studentPackageId: true } });
  if (pkg?.studentPackageId) await refreshPackageStatus(pkg.studentPackageId);

  await announceReport(record, input, createdHomework, isFirstFiling);

  return { status: finalStatus, homeworkAdded: createdHomework.length };
}

async function announceReport(
  record: LoadedRecord,
  input: ClassReportInput,
  homework: { id: string; title: string; dueAt: Date | null }[],
  isFirstFiling: boolean,
) {
  const studentUserId = record.student.userId;
  const subject = record.subject.name;

  if (homework.length > 0) {
    await createNotification({
      userId: studentUserId,
      type: "HOMEWORK_ASSIGNED",
      title: homework.length === 1 ? `Homework: ${homework[0].title}` : `${homework.length} homework tasks set`,
      body: `${subject} · from ${record.mentor.user.name}`,
      linkUrl: "/student/homework",
    });
  }

  if (!isFirstFiling) return;

  await createNotification({
    userId: studentUserId,
    type: "PROGRESS_REPORT",
    title: `Class report: ${subject}`,
    body: input.topicsCovered.length > 0 ? `Covered: ${input.topicsCovered.join(", ")}` : undefined,
    linkUrl: "/student/progress",
  });

  const parents = await prisma.user.findMany({
    where: { id: { in: record.student.parentLinks.map((link) => link.parent.userId) } },
    select: { id: true, name: true, email: true },
  });

  const attendanceLabel = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" }[input.attendance];
  for (const parent of parents) {
    const mail = classReportEmail({
      parentName: parent.name,
      studentName: record.student.user.name,
      subjectName: subject,
      teacherName: record.mentor.user.name,
      when: formatClassTime(record.scheduledAt),
      attendance: attendanceLabel,
      topicsCovered: input.topicsCovered,
      remarks: input.remarks,
      homework: homework.map((item) => ({
        title: item.title,
        due: item.dueAt ? item.dueAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null,
      })),
      // Phase 9 builds the parent dashboard; the root redirects by role.
      progressUrl: appUrl("/"),
    });
    await sendEmail({ to: parent.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: parent.id,
      type: "PROGRESS_REPORT",
      title: `${record.student.user.name}: ${subject} class report`,
      body: `${attendanceLabel}${input.topicsCovered.length > 0 ? ` · ${input.topicsCovered.join(", ")}` : ""}`,
      linkUrl: "/",
    });
  }
}

// ---------------------------------------------------------------------------
// Classes waiting on a report
// ---------------------------------------------------------------------------

/** The teacher's backlog: classes that have started but have no report yet. */
export async function listReportsDue(mentorUserId: string) {
  const rows = await prisma.booking.findMany({
    where: {
      mentor: { userId: mentorUserId },
      status: { in: ["PENDING", "CONFIRMED"] },
      scheduledAt: { lte: new Date() },
      report: null,
    },
    orderBy: { scheduledAt: "desc" },
    take: 50,
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      plannedTopic: true,
      subject: { select: { name: true } },
      student: { select: { id: true, user: { select: { name: true } } } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    plannedTopic: row.plannedTopic,
    subjectName: row.subject.name,
    studentId: row.student.id,
    studentName: row.student.user.name,
  }));
}

// ---------------------------------------------------------------------------
// Homework
// ---------------------------------------------------------------------------

const homeworkSelect = {
  id: true,
  title: true,
  instructions: true,
  dueAt: true,
  status: true,
  submissionNote: true,
  submittedAt: true,
  feedback: true,
  reviewedAt: true,
  createdAt: true,
  booking: {
    select: {
      id: true,
      scheduledAt: true,
      subject: { select: { name: true } },
      mentor: { select: { userId: true, user: { select: { name: true } } } },
      student: { select: { id: true, userId: true, user: { select: { name: true } } } },
    },
  },
} as const;

type HomeworkRow = NonNullable<Awaited<ReturnType<typeof findHomework>>>;

function findHomework(id: string) {
  return prisma.homework.findUnique({ where: { id }, select: homeworkSelect });
}

function homeworkDto(row: HomeworkRow) {
  const overdue = row.status === "ASSIGNED" && row.dueAt !== null && row.dueAt.getTime() < Date.now();
  return {
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    dueAt: row.dueAt?.toISOString() ?? null,
    status: row.status,
    overdue,
    submissionNote: row.submissionNote,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    feedback: row.feedback,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    bookingId: row.booking.id,
    classAt: row.booking.scheduledAt.toISOString(),
    subjectName: row.booking.subject.name,
    mentorName: row.booking.mentor.user.name,
    studentId: row.booking.student.id,
    studentName: row.booking.student.user.name,
  };
}

export type HomeworkDto = ReturnType<typeof homeworkDto>;

/** A student's own homework, or a teacher's set homework across their students. */
export async function listHomework(viewer: Viewer, filters: { studentProfileId?: string } = {}) {
  let where;
  if (viewer.role === "STUDENT") {
    where = { booking: { student: { userId: viewer.id } } };
  } else if (viewer.role === "MENTOR") {
    where = {
      booking: {
        mentor: { userId: viewer.id },
        ...(filters.studentProfileId ? { studentId: filters.studentProfileId } : {}),
      },
    };
  } else {
    throw new ForbiddenError("Only students and teachers have homework");
  }

  const rows = await prisma.homework.findMany({
    where,
    select: homeworkSelect,
    orderBy: [{ status: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: 200,
  });
  return rows.map(homeworkDto);
}

/**
 * Student marks done (ASSIGNED -> SUBMITTED), teacher reviews (SUBMITTED ->
 * REVIEWED) or edits an item still ASSIGNED. Each side can only make its own
 * moves on its own homework.
 */
export async function actOnHomework(viewer: Viewer, homeworkId: string, action: HomeworkAction) {
  const row = await findHomework(homeworkId);
  if (!row) throw new ForbiddenError("Homework not found");

  const isStudent = row.booking.student.userId === viewer.id;
  const isTeacher = row.booking.mentor.userId === viewer.id;
  if (!isStudent && !isTeacher) throw new ForbiddenError("Homework not found");

  if (action.action === "submit") {
    if (!isStudent) throw new ForbiddenError("Only the student can mark homework as done");
    if (row.status !== "ASSIGNED") throw new SchedulingValidationError("This homework is already handed in.");
    await prisma.homework.update({
      where: { id: homeworkId },
      data: { status: "SUBMITTED", submissionNote: action.note ?? null, submittedAt: new Date() },
    });
    await recordAuditLog({
      actorId: viewer.id,
      action: AUDIT_ACTIONS.HOMEWORK_SUBMITTED,
      resourceType: "Homework",
      resourceId: homeworkId,
    });
    await createNotification({
      userId: row.booking.mentor.userId,
      type: "HOMEWORK_SUBMITTED",
      title: `${row.booking.student.user.name} finished "${row.title}"`,
      body: action.note,
      linkUrl: "/mentor/homework",
    });
  } else if (action.action === "review") {
    if (!isTeacher) throw new ForbiddenError("Only the teacher can review homework");
    if (row.status !== "SUBMITTED") throw new SchedulingValidationError("Only handed-in homework can be reviewed.");
    await prisma.homework.update({
      where: { id: homeworkId },
      data: { status: "REVIEWED", feedback: action.feedback ?? null, reviewedAt: new Date() },
    });
    await recordAuditLog({
      actorId: viewer.id,
      action: AUDIT_ACTIONS.HOMEWORK_REVIEWED,
      resourceType: "Homework",
      resourceId: homeworkId,
    });
    await createNotification({
      userId: row.booking.student.userId,
      type: "HOMEWORK_REVIEWED",
      title: `"${row.title}" reviewed`,
      body: action.feedback,
      linkUrl: "/student/homework",
    });
  } else {
    if (!isTeacher) throw new ForbiddenError("Only the teacher can edit homework");
    if (row.status !== "ASSIGNED") {
      throw new SchedulingValidationError("Homework can't be edited once the student has handed it in.");
    }
    await prisma.homework.update({
      where: { id: homeworkId },
      data: {
        ...(action.title !== undefined ? { title: action.title } : {}),
        ...(action.instructions !== undefined ? { instructions: action.instructions } : {}),
        ...(action.dueAt !== undefined ? { dueAt: action.dueAt } : {}),
      },
    });
  }

  const updated = await findHomework(homeworkId);
  return homeworkDto(updated!);
}

/** Removes homework the teacher set by mistake — only before it's handed in. */
export async function removeHomework(viewer: Viewer, homeworkId: string) {
  const row = await findHomework(homeworkId);
  if (!row || row.booking.mentor.userId !== viewer.id) throw new ForbiddenError("Homework not found");
  if (row.status !== "ASSIGNED") {
    throw new SchedulingValidationError("Homework can't be removed once the student has handed it in.");
  }
  await prisma.homework.delete({ where: { id: homeworkId } });
  await recordAuditLog({
    actorId: viewer.id,
    action: AUDIT_ACTIONS.HOMEWORK_REMOVED,
    resourceType: "Homework",
    resourceId: homeworkId,
    metadata: { bookingId: row.booking.id, title: row.title },
  });
  return { id: homeworkId, removed: true };
}
