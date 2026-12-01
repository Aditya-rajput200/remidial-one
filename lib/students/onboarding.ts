import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { hashPassword } from "@/lib/auth/password";
import { generateRawToken, hashToken } from "@/lib/auth/tokens";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import {
  parentAccountReadyEmail,
  studentOnboardedEmail,
  teacherAssignedEmail,
} from "@/lib/email/templates";
import { applyStage } from "@/lib/leads/service";
import { OnboardingConflictError, OnboardingValidationError } from "@/lib/students/errors";
import type { OnboardStudentInput, RequirementInput } from "@/lib/validation/students";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Counsellor-led student onboarding (docs/enhancement-audit-and-plan.md Phase 3).
 *
 * One transaction creates or converts the student, writes their subject
 * requirements with the teacher assignment on each, and links the parent. The
 * side effects a failed write must not leave behind — emails, notifications,
 * audit entries — all happen afterwards, best-effort, mirroring the rule the
 * rest of this codebase follows (lib/notifications/create.ts).
 *
 * Duplicate prevention is by email: a second onboarding of the same address
 * reuses the existing student rather than creating a parallel profile, which
 * is the brief's "avoid duplicate student profiles when converting leads".
 */

/** 24h, matching the CRM provisioning flow and the teacher approval email. */
const SET_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;

export { OnboardingConflictError, OnboardingValidationError } from "@/lib/students/errors";

export type OnboardResult = {
  studentProfileId: string;
  studentUserId: string;
  created: boolean;
  parentUserId: string | null;
  /** Assignments where the teacher doesn't list the subject — surfaced, not blocked. */
  warnings: string[];
};

type MentorCheck = {
  id: string;
  status: string;
  userId: string;
  name: string;
  subjectIds: Set<string>;
};

/**
 * A teacher may only be assigned if their application is finished. The
 * subject match is checked but NOT enforced: most live mentor profiles have
 * no subjects recorded yet, so a hard rule would make assignment impossible.
 * The mismatch comes back as a warning and goes into the audit metadata.
 */
async function loadAssignableMentors(mentorIds: string[]): Promise<Map<string, MentorCheck>> {
  if (mentorIds.length === 0) return new Map();

  const mentors = await prisma.mentorProfile.findMany({
    where: { id: { in: mentorIds } },
    select: {
      id: true,
      status: true,
      userId: true,
      user: { select: { name: true } },
      subjects: { select: { id: true } },
    },
  });

  const found = new Map<string, MentorCheck>(
    mentors.map((mentor) => [
      mentor.id,
      {
        id: mentor.id,
        status: mentor.status,
        userId: mentor.userId,
        name: mentor.user.name,
        subjectIds: new Set(mentor.subjects.map((subject) => subject.id)),
      },
    ]),
  );

  for (const mentorId of mentorIds) {
    const mentor = found.get(mentorId);
    if (!mentor) throw new OnboardingValidationError("One of the selected teachers no longer exists.");
    if (mentor.status !== "ACTIVE" && mentor.status !== "VERIFIED") {
      throw new OnboardingValidationError(
        `${mentor.name} can't be assigned yet — their application is ${mentor.status.toLowerCase().replace(/_/g, " ")}.`,
      );
    }
  }

  return found;
}

async function loadSubjects(subjectIds: string[]) {
  if (subjectIds.length === 0) return new Map<string, { id: string; name: string }>();
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
    select: { id: true, name: true },
  });
  if (subjects.length !== new Set(subjectIds).size) {
    throw new OnboardingValidationError("One of the selected subjects no longer exists.");
  }
  return new Map(subjects.map((subject) => [subject.id, subject]));
}

/** Confirms a counsellor id really belongs to someone who can hold students. */
async function assertCounsellor(counsellorId: string) {
  const user = await prisma.user.findUnique({ where: { id: counsellorId }, select: { role: true, status: true } });
  if (!user) throw new OnboardingValidationError("The selected counsellor no longer exists.");
  if (user.status !== "ACTIVE") throw new OnboardingValidationError("That counsellor's account isn't active.");
  const allowed = ["COUNSELOR", "ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"];
  if (!allowed.includes(user.role)) {
    throw new OnboardingValidationError("That user can't be assigned as a counsellor.");
  }
}

export async function onboardStudent(
  actor: { id: string },
  input: OnboardStudentInput,
): Promise<OnboardResult> {
  const subjectIds = input.requirements.map((requirement) => requirement.subjectId);
  if (new Set(subjectIds).size !== subjectIds.length) {
    throw new OnboardingValidationError("Each subject can only be added once.");
  }

  const mentorIds = input.requirements
    .map((requirement) => requirement.assignedMentorId)
    .filter((id): id is string => Boolean(id));

  const [subjects, mentors] = await Promise.all([loadSubjects(subjectIds), loadAssignableMentors(mentorIds)]);
  if (input.assignedCounsellorId) await assertCounsellor(input.assignedCounsellorId);

  const warnings: string[] = [];
  for (const requirement of input.requirements) {
    if (!requirement.assignedMentorId) continue;
    const mentor = mentors.get(requirement.assignedMentorId)!;
    if (!mentor.subjectIds.has(requirement.subjectId)) {
      warnings.push(
        `${mentor.name} doesn't list ${subjects.get(requirement.subjectId)!.name} among their subjects — add it on their profile so subject matching stays accurate.`,
      );
    }
  }

  // Resolve the student account before the transaction: a cross-role email
  // clash is a conflict we want to report without having opened one.
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, role: true, name: true, studentProfile: { select: { id: true } } },
  });

  if (existingUser && existingUser.role !== "STUDENT") {
    throw new OnboardingConflictError(
      `${input.email} already has a ${existingUser.role.toLowerCase().replace(/_/g, " ")} account. Use a different email for the student.`,
    );
  }
  if (input.studentProfileId && existingUser?.studentProfile?.id && existingUser.studentProfile.id !== input.studentProfileId) {
    throw new OnboardingConflictError("That email belongs to a different student profile.");
  }

  // Converting a lead is idempotent: a lead already linked to a student can't
  // be converted again (a double click, or two counsellors at once). The
  // unique CounsellingRequest.convertedStudentId backs this up in the DB.
  if (input.counsellingRequestId) {
    const lead = await prisma.counsellingRequest.findUnique({
      where: { id: input.counsellingRequestId },
      select: { convertedStudentId: true, archivedAt: true, transferredAt: true },
    });
    if (lead?.convertedStudentId) {
      throw new OnboardingConflictError("This lead has already been converted to a student. Open the student record instead.");
    }
    if (lead?.transferredAt) {
      throw new OnboardingConflictError("This inquiry was sent to Teacher Leads and can't be converted to a student.");
    }
  }

  const rawStudentReset = existingUser ? null : generateRawToken();
  const parentPlan = input.parent ? await planParentAccount(input.parent.email) : null;

  const result = await prisma.$transaction(async (tx) => {
    const profileData = {
      grade: input.grade,
      curriculum: input.curriculum,
      learningGoals: input.learningGoals,
      preferredTime: input.preferredTime,
      phone: input.phone,
      whatsapp: input.whatsapp,
      board: input.board,
      school: input.school,
      city: input.city,
      assignedCounsellorId: input.assignedCounsellorId ?? undefined,
      onboardedAt: new Date(),
      onboardedById: actor.id,
    } satisfies Prisma.StudentProfileUncheckedUpdateInput;

    let studentProfileId: string;
    let studentUserId: string;
    let created = false;

    if (existingUser) {
      studentUserId = existingUser.id;
      if (existingUser.studentProfile) {
        studentProfileId = existingUser.studentProfile.id;
        await tx.studentProfile.update({ where: { id: studentProfileId }, data: profileData });
      } else {
        // A STUDENT user with no profile row shouldn't happen, but repairing
        // it is strictly better than refusing to onboard them.
        const profile = await tx.studentProfile.create({
          data: { ...profileData, userId: existingUser.id },
          select: { id: true },
        });
        studentProfileId = profile.id;
      }
      // Don't silently rename someone who already has an account.
      if (!existingUser.name) {
        await tx.user.update({ where: { id: existingUser.id }, data: { name: input.name } });
      }
    } else {
      created = true;
      const user = await tx.user.create({
        data: {
          email: input.email,
          name: input.name,
          // A random hash, never shared: the student sets a real password via
          // the emailed reset token below.
          passwordHash: await hashPassword(generateRawToken()),
          role: "STUDENT",
          status: "PENDING_VERIFICATION",
          studentProfile: { create: profileData },
        },
        select: { id: true, studentProfile: { select: { id: true } } },
      });
      studentUserId = user.id;
      studentProfileId = user.studentProfile!.id;

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawStudentReset!),
          expiresAt: new Date(Date.now() + SET_PASSWORD_TTL_MS),
        },
      });
    }

    for (const requirement of input.requirements) {
      await upsertRequirementTx(tx, { studentProfileId, actorId: actor.id, requirement });
    }

    let parentUserId: string | null = null;
    if (input.parent && parentPlan) {
      parentUserId = await linkParentTx(tx, {
        studentProfileId,
        actorId: actor.id,
        parent: input.parent,
        plan: parentPlan,
      });
    }

    if (input.counsellingRequestId) {
      const request = await tx.counsellingRequest.findUnique({
        where: { id: input.counsellingRequestId },
        select: { id: true },
      });
      if (request) {
        // A conditional update: if another conversion linked this lead first,
        // zero rows match and the whole onboarding rolls back.
        const linked = await tx.counsellingRequest.updateMany({
          where: { id: request.id, convertedStudentId: null },
          data: { nextFollowUpAt: null, convertedStudentId: studentProfileId, convertedAt: new Date() },
        });
        if (linked.count === 0) {
          throw new OnboardingConflictError("This lead has already been converted to a student.");
        }
        await tx.counsellingRequest.updateMany({
          where: { id: request.id, contactedAt: null },
          data: { contactedAt: new Date() },
        });
        // Not automatic: CONVERTED is only ever reached through here.
        await applyStage(tx, request.id, "CONVERTED", {
          actorId: actor.id,
          automatic: false,
          reason: `Converted to student ${input.name}`,
        });
        await tx.counsellingRequestActivity.create({
          data: {
            requestId: request.id,
            authorId: actor.id,
            outcome: "CONVERTED",
            note: `Converted to student ${input.name}.`,
          },
        });
      }
    }

    return { studentProfileId, studentUserId, created, parentUserId };
  });

  await notifyOnboarding({
    actorId: actor.id,
    input,
    subjects,
    mentors,
    result,
    rawStudentReset,
    parentPlan,
    warnings,
  });

  return { ...result, warnings };
}

// ---------------------------------------------------------------------------
// Requirements
// ---------------------------------------------------------------------------

type Tx = Prisma.TransactionClient;

async function upsertRequirementTx(
  tx: Tx,
  args: { studentProfileId: string; actorId: string; requirement: RequirementInput },
) {
  const { studentProfileId, actorId, requirement } = args;
  const assigned = requirement.assignedMentorId ?? null;

  return tx.studentSubjectRequirement.upsert({
    where: { studentId_subjectId: { studentId: studentProfileId, subjectId: requirement.subjectId } },
    // Re-adding a subject reactivates the existing row rather than creating a
    // second one (the @@unique in schema.prisma enforces that).
    update: {
      gradeLabel: requirement.gradeLabel,
      goals: requirement.goals,
      classesPerWeek: requirement.classesPerWeek,
      preferredSlots: requirement.preferredSlots,
      status: "ACTIVE",
      ...(assigned ? { assignedMentorId: assigned, assignedAt: new Date(), assignedById: actorId } : {}),
    },
    create: {
      studentId: studentProfileId,
      subjectId: requirement.subjectId,
      gradeLabel: requirement.gradeLabel,
      goals: requirement.goals,
      classesPerWeek: requirement.classesPerWeek,
      preferredSlots: requirement.preferredSlots,
      ...(assigned ? { assignedMentorId: assigned, assignedAt: new Date(), assignedById: actorId } : {}),
    },
    select: { id: true },
  });
}

// ---------------------------------------------------------------------------
// Parent linking
// ---------------------------------------------------------------------------

type ParentPlan = {
  existingUserId: string | null;
  rawReset: string | null;
};

/**
 * Decides whether the parent needs an account, before any write. A parent who
 * already has one is reused (a second child links to the same login); an
 * address belonging to a non-parent role is a conflict.
 */
async function planParentAccount(email: string): Promise<ParentPlan> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!existing) return { existingUserId: null, rawReset: generateRawToken() };
  if (existing.role !== "PARENT") {
    throw new OnboardingConflictError(
      `${email} already has a ${existing.role.toLowerCase().replace(/_/g, " ")} account and can't also be a parent account.`,
    );
  }
  return { existingUserId: existing.id, rawReset: null };
}

async function linkParentTx(
  tx: Tx,
  args: {
    studentProfileId: string;
    actorId: string;
    parent: { name: string; email: string; phone?: string };
    plan: ParentPlan;
  },
): Promise<string> {
  const { studentProfileId, parent, plan } = args;

  let parentUserId = plan.existingUserId;

  if (!parentUserId) {
    const user = await tx.user.create({
      data: {
        email: parent.email,
        name: parent.name,
        passwordHash: await hashPassword(generateRawToken()),
        role: "PARENT",
        status: "PENDING_VERIFICATION",
        parentProfile: { create: {} },
      },
      select: { id: true },
    });
    parentUserId = user.id;
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(plan.rawReset!),
        expiresAt: new Date(Date.now() + SET_PASSWORD_TTL_MS),
      },
    });
  }

  // Only fill contact gaps on an existing parent — never overwrite.
  const parentProfile = await tx.parentProfile.upsert({
    where: { userId: parentUserId },
    update: {},
    create: { userId: parentUserId, phone: parent.phone ?? null },
    select: { id: true, phone: true },
  });
  if (!parentProfile.phone && parent.phone) {
    await tx.parentProfile.update({ where: { id: parentProfile.id }, data: { phone: parent.phone } });
  }

  // APPROVED on creation: the counsellor linking them *is* the approval. There
  // is no self-service parent linking, which would be a route onto a minor's
  // records (docs/enhancement-audit-and-plan.md §5.7).
  await tx.parentChildLink.upsert({
    where: { parentId_studentId: { parentId: parentProfile.id, studentId: studentProfileId } },
    update: { status: "APPROVED" },
    create: { parentId: parentProfile.id, studentId: studentProfileId, status: "APPROVED" },
  });

  return parentUserId;
}

// ---------------------------------------------------------------------------
// Side effects — never inside the transaction, never fatal
// ---------------------------------------------------------------------------

async function notifyOnboarding(args: {
  actorId: string;
  input: OnboardStudentInput;
  subjects: Map<string, { id: string; name: string }>;
  mentors: Map<string, MentorCheck>;
  result: { studentProfileId: string; studentUserId: string; created: boolean; parentUserId: string | null };
  rawStudentReset: string | null;
  parentPlan: ParentPlan | null;
  warnings: string[];
}) {
  const { actorId, input, subjects, mentors, result, rawStudentReset, parentPlan, warnings } = args;

  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.STUDENT_ONBOARDED,
    resourceType: "StudentProfile",
    resourceId: result.studentProfileId,
    metadata: {
      created: result.created,
      subjectIds: input.requirements.map((r) => r.subjectId),
      assignedMentorIds: input.requirements.map((r) => r.assignedMentorId ?? null),
      assignedCounsellorId: input.assignedCounsellorId ?? null,
      parentLinked: Boolean(result.parentUserId),
      counsellingRequestId: input.counsellingRequestId ?? null,
      subjectMismatchWarnings: warnings.length,
    },
  });

  if (input.counsellingRequestId) {
    await recordAuditLog({
      actorId,
      action: AUDIT_ACTIONS.COUNSELLING_REQUEST_CONVERTED,
      resourceType: "CounsellingRequest",
      resourceId: input.counsellingRequestId,
      metadata: { studentProfileId: result.studentProfileId },
    });
  }

  const subjectNames = input.requirements
    .map((requirement) => subjects.get(requirement.subjectId)?.name)
    .filter((name): name is string => Boolean(name));

  // Student
  const studentMail = studentOnboardedEmail({
    studentName: input.name,
    subjects: subjectNames,
    setPasswordUrl: rawStudentReset ? appUrl(`/reset-password?token=${rawStudentReset}`) : undefined,
    dashboardUrl: appUrl("/student/dashboard"),
  });
  await sendEmail({ to: input.email, subject: studentMail.subject, html: studentMail.html });
  await createNotification({
    userId: result.studentUserId,
    type: "STUDENT_ONBOARDED",
    title: "You're enrolled",
    body: subjectNames.length > 0 ? `Subjects: ${subjectNames.join(", ")}` : undefined,
    linkUrl: "/student/dashboard",
  });

  // Teachers — one per assigned subject, so a teacher taking two subjects for
  // the same student hears about both.
  for (const requirement of input.requirements) {
    if (!requirement.assignedMentorId) continue;
    const mentor = mentors.get(requirement.assignedMentorId);
    const subject = subjects.get(requirement.subjectId);
    if (!mentor || !subject) continue;

    await recordAuditLog({
      actorId,
      action: AUDIT_ACTIONS.STUDENT_TEACHER_ASSIGNED,
      resourceType: "StudentSubjectRequirement",
      resourceId: result.studentProfileId,
      metadata: {
        studentProfileId: result.studentProfileId,
        subjectId: subject.id,
        mentorProfileId: mentor.id,
        subjectMismatch: !mentor.subjectIds.has(subject.id),
      },
    });

    const teacherUser = await prisma.user.findUnique({
      where: { id: mentor.userId },
      select: { email: true, name: true },
    });
    if (teacherUser) {
      const mail = teacherAssignedEmail({
        teacherName: teacherUser.name,
        studentName: input.name,
        subjectName: subject.name,
        gradeLabel: requirement.gradeLabel,
        goals: requirement.goals,
        dashboardUrl: appUrl("/mentor/students"),
      });
      await sendEmail({ to: teacherUser.email, subject: mail.subject, html: mail.html });
    }
    await createNotification({
      userId: mentor.userId,
      type: "TEACHER_ASSIGNED",
      title: `New student: ${input.name}`,
      body: `${subject.name}${requirement.gradeLabel ? ` · ${requirement.gradeLabel}` : ""}`,
      linkUrl: "/mentor/students",
    });
  }

  // Parent
  if (input.parent && result.parentUserId) {
    await recordAuditLog({
      actorId,
      action: AUDIT_ACTIONS.PARENT_LINKED,
      resourceType: "StudentProfile",
      resourceId: result.studentProfileId,
      metadata: { parentUserId: result.parentUserId, provisioned: Boolean(parentPlan?.rawReset) },
    });

    if (parentPlan?.rawReset) {
      const mail = parentAccountReadyEmail({
        parentName: input.parent.name,
        studentName: input.name,
        setPasswordUrl: appUrl(`/reset-password?token=${parentPlan.rawReset}`),
      });
      await sendEmail({ to: input.parent.email, subject: mail.subject, html: mail.html });
    }
    await createNotification({
      userId: result.parentUserId,
      type: "PARENT_LINKED",
      title: `${input.name} is enrolled`,
      body: subjectNames.length > 0 ? `Subjects: ${subjectNames.join(", ")}` : undefined,
      // Phase 9 builds /parent; until then the link lands them on their
      // dashboard root, which redirects appropriately.
      linkUrl: "/",
    });
  }

  // The counsellor who now owns this student (when it isn't the actor).
  if (input.assignedCounsellorId && input.assignedCounsellorId !== actorId) {
    await recordAuditLog({
      actorId,
      action: AUDIT_ACTIONS.STUDENT_COUNSELLOR_ASSIGNED,
      resourceType: "StudentProfile",
      resourceId: result.studentProfileId,
      metadata: { counsellorId: input.assignedCounsellorId },
    });
    await createNotification({
      userId: input.assignedCounsellorId,
      type: "STUDENT_ONBOARDED",
      title: `${input.name} assigned to you`,
      linkUrl: `/admin/students/${result.studentProfileId}`,
    });
  }
}

// ---------------------------------------------------------------------------
// Post-onboarding assignment changes
// ---------------------------------------------------------------------------

export type RequirementChange = {
  gradeLabel?: string;
  goals?: string;
  classesPerWeek?: number;
  preferredSlots?: string[];
  assignedMentorId?: string | null;
  status?: "ACTIVE" | "PAUSED" | "COMPLETED" | "DROPPED";
  reason?: string;
};

/**
 * Edits one requirement. Moving an already-assigned subject to a different
 * teacher needs a reason — it is the change a parent is most likely to query
 * later, so it must be answerable from the audit log.
 */
export async function updateRequirement(
  actor: { id: string },
  studentProfileId: string,
  requirementId: string,
  change: RequirementChange,
) {
  const existing = await prisma.studentSubjectRequirement.findUnique({
    where: { id: requirementId },
    select: {
      id: true,
      studentId: true,
      subjectId: true,
      assignedMentorId: true,
      subject: { select: { id: true, name: true } },
      student: { select: { user: { select: { name: true } } } },
    },
  });

  if (!existing || existing.studentId !== studentProfileId) {
    throw new ForbiddenError("Requirement not found");
  }

  const changingTeacher =
    change.assignedMentorId !== undefined && change.assignedMentorId !== existing.assignedMentorId;
  const isReassignment = changingTeacher && Boolean(existing.assignedMentorId);

  if (isReassignment && !change.reason) {
    throw new OnboardingValidationError("Give a reason for moving this subject to a different teacher.");
  }

  let mentor: MentorCheck | undefined;
  let subjectMismatch = false;
  if (changingTeacher && change.assignedMentorId) {
    const mentors = await loadAssignableMentors([change.assignedMentorId]);
    mentor = mentors.get(change.assignedMentorId)!;
    subjectMismatch = !mentor.subjectIds.has(existing.subjectId);
  }

  const updated = await prisma.studentSubjectRequirement.update({
    where: { id: requirementId },
    data: {
      ...(change.gradeLabel !== undefined ? { gradeLabel: change.gradeLabel } : {}),
      ...(change.goals !== undefined ? { goals: change.goals } : {}),
      ...(change.classesPerWeek !== undefined ? { classesPerWeek: change.classesPerWeek } : {}),
      ...(change.preferredSlots !== undefined ? { preferredSlots: change.preferredSlots } : {}),
      ...(change.status !== undefined ? { status: change.status } : {}),
      ...(changingTeacher
        ? {
            assignedMentorId: change.assignedMentorId,
            assignedAt: change.assignedMentorId ? new Date() : null,
            assignedById: change.assignedMentorId ? actor.id : null,
          }
        : {}),
    },
    select: { id: true, assignedMentorId: true, status: true },
  });

  await recordAuditLog({
    actorId: actor.id,
    action: changingTeacher
      ? isReassignment
        ? AUDIT_ACTIONS.STUDENT_TEACHER_REASSIGNED
        : AUDIT_ACTIONS.STUDENT_TEACHER_ASSIGNED
      : AUDIT_ACTIONS.STUDENT_REQUIREMENT_UPDATED,
    resourceType: "StudentSubjectRequirement",
    resourceId: requirementId,
    metadata: {
      studentProfileId,
      subjectId: existing.subjectId,
      previousMentorProfileId: existing.assignedMentorId,
      mentorProfileId: updated.assignedMentorId,
      status: updated.status,
      reason: change.reason ?? null,
      subjectMismatch,
    },
  });

  // Tell the incoming teacher; the outgoing one is told they no longer hold it.
  if (changingTeacher && mentor) {
    const teacherUser = await prisma.user.findUnique({
      where: { id: mentor.userId },
      select: { email: true, name: true },
    });
    if (teacherUser) {
      const mail = teacherAssignedEmail({
        teacherName: teacherUser.name,
        studentName: existing.student.user.name,
        subjectName: existing.subject.name,
        gradeLabel: change.gradeLabel,
        goals: change.goals,
        dashboardUrl: appUrl("/mentor/students"),
      });
      await sendEmail({ to: teacherUser.email, subject: mail.subject, html: mail.html });
    }
    await createNotification({
      userId: mentor.userId,
      type: "TEACHER_ASSIGNED",
      title: `New student: ${existing.student.user.name}`,
      body: existing.subject.name,
      linkUrl: "/mentor/students",
    });
  }

  if (isReassignment && existing.assignedMentorId) {
    const previous = await prisma.mentorProfile.findUnique({
      where: { id: existing.assignedMentorId },
      select: { userId: true },
    });
    if (previous) {
      await createNotification({
        userId: previous.userId,
        type: "TEACHER_ASSIGNED",
        title: `${existing.subject.name} reassigned`,
        body: `${existing.student.user.name} is no longer assigned to you for this subject.`,
        linkUrl: "/mentor/students",
      });
    }
  }

  return { subjectMismatch };
}

/** Adds a subject to an already-onboarded student. */
export async function addRequirement(
  actor: { id: string },
  studentProfileId: string,
  requirement: RequirementInput,
) {
  const [subjects, mentors] = await Promise.all([
    loadSubjects([requirement.subjectId]),
    loadAssignableMentors(requirement.assignedMentorId ? [requirement.assignedMentorId] : []),
  ]);

  const created = await upsertRequirementTx(prisma, { studentProfileId, actorId: actor.id, requirement });
  const subject = subjects.get(requirement.subjectId)!;
  const mentor = requirement.assignedMentorId ? mentors.get(requirement.assignedMentorId) : undefined;
  const subjectMismatch = mentor ? !mentor.subjectIds.has(requirement.subjectId) : false;

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.STUDENT_REQUIREMENT_ADDED,
    resourceType: "StudentSubjectRequirement",
    resourceId: created.id,
    metadata: {
      studentProfileId,
      subjectId: subject.id,
      mentorProfileId: mentor?.id ?? null,
      subjectMismatch,
    },
  });

  if (mentor) {
    const student = await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: { user: { select: { name: true } } },
    });
    const teacherUser = await prisma.user.findUnique({
      where: { id: mentor.userId },
      select: { email: true, name: true },
    });
    if (student && teacherUser) {
      const mail = teacherAssignedEmail({
        teacherName: teacherUser.name,
        studentName: student.user.name,
        subjectName: subject.name,
        gradeLabel: requirement.gradeLabel,
        goals: requirement.goals,
        dashboardUrl: appUrl("/mentor/students"),
      });
      await sendEmail({ to: teacherUser.email, subject: mail.subject, html: mail.html });
      await createNotification({
        userId: mentor.userId,
        type: "TEACHER_ASSIGNED",
        title: `New student: ${student.user.name}`,
        body: subject.name,
        linkUrl: "/mentor/students",
      });
    }
  }

  return { requirementId: created.id, subjectMismatch };
}

/** Links an additional parent to an existing student. */
export async function linkParent(
  actor: { id: string },
  studentProfileId: string,
  parent: { name: string; email: string; phone?: string },
) {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { id: true, user: { select: { name: true } } },
  });
  if (!student) throw new ForbiddenError("Student not found");

  const plan = await planParentAccount(parent.email);
  const parentUserId = await prisma.$transaction((tx) =>
    linkParentTx(tx, { studentProfileId, actorId: actor.id, parent, plan }),
  );

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.PARENT_LINKED,
    resourceType: "StudentProfile",
    resourceId: studentProfileId,
    metadata: { parentUserId, provisioned: Boolean(plan.rawReset) },
  });

  if (plan.rawReset) {
    const mail = parentAccountReadyEmail({
      parentName: parent.name,
      studentName: student.user.name,
      setPasswordUrl: appUrl(`/reset-password?token=${plan.rawReset}`),
    });
    await sendEmail({ to: parent.email, subject: mail.subject, html: mail.html });
  }
  await createNotification({
    userId: parentUserId,
    type: "PARENT_LINKED",
    title: `${student.user.name} is enrolled`,
    linkUrl: "/",
  });

  return { parentUserId, provisioned: Boolean(plan.rawReset) };
}
