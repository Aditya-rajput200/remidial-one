import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { assignCounsellorSchema } from "@/lib/validation/students";
import { OnboardingValidationError } from "@/lib/students/errors";
import { createNotification } from "@/lib/notifications/create";

/** Full onboarding state for one student: requirements, teachers, parents. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("students.read");
    const { id } = await params;

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        grade: true,
        curriculum: true,
        board: true,
        school: true,
        city: true,
        phone: true,
        whatsapp: true,
        learningGoals: true,
        preferredTime: true,
        subjectsOfInterest: true,
        onboardedAt: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, status: true, createdAt: true, timezone: true } },
        assignedCounsellor: { select: { id: true, name: true, email: true } },
        onboardedBy: { select: { id: true, name: true } },
        requirements: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            gradeLabel: true,
            goals: true,
            classesPerWeek: true,
            preferredSlots: true,
            status: true,
            assignedAt: true,
            subject: { select: { id: true, name: true, slug: true } },
            assignedMentor: {
              select: {
                id: true,
                status: true,
                user: { select: { name: true, email: true } },
                subjects: { select: { id: true } },
              },
            },
            assignedBy: { select: { name: true } },
          },
        },
        parentLinks: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            parent: { select: { id: true, user: { select: { id: true, name: true, email: true, status: true } } } },
          },
        },
        bookings: {
          take: 20,
          orderBy: { scheduledAt: "desc" },
          select: {
            id: true,
            scheduledAt: true,
            durationMinutes: true,
            status: true,
            subject: { select: { name: true } },
            mentor: { select: { user: { select: { name: true } } } },
          },
        },
      },
    });

    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

    // Flag assignments where the teacher doesn't list the subject, so the UI
    // can show it without each client re-deriving the rule.
    const requirements = student.requirements.map((requirement) => ({
      ...requirement,
      subjectMismatch: requirement.assignedMentor
        ? !requirement.assignedMentor.subjects.some((subject) => subject.id === requirement.subject.id)
        : false,
    }));

    return NextResponse.json({ student: { ...student, requirements } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Reassigns (or clears) the counsellor who owns this student. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("students.assign");
    const { id } = await params;
    const { assignedCounsellorId } = assignCounsellorSchema.parse(await request.json());

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      select: { id: true, assignedCounsellorId: true, user: { select: { name: true } } },
    });
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

    if (assignedCounsellorId) {
      const candidate = await prisma.user.findUnique({
        where: { id: assignedCounsellorId },
        select: { role: true, status: true },
      });
      if (!candidate || candidate.status !== "ACTIVE") {
        throw new OnboardingValidationError("That counsellor's account isn't active.");
      }
      if (!["COUNSELOR", "ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"].includes(candidate.role)) {
        throw new OnboardingValidationError("That user can't be assigned as a counsellor.");
      }
    }

    await prisma.studentProfile.update({ where: { id }, data: { assignedCounsellorId } });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.STUDENT_COUNSELLOR_ASSIGNED,
      resourceType: "StudentProfile",
      resourceId: id,
      metadata: { previousCounsellorId: student.assignedCounsellorId, counsellorId: assignedCounsellorId },
    });

    if (assignedCounsellorId && assignedCounsellorId !== actor.id) {
      await createNotification({
        userId: assignedCounsellorId,
        type: "STUDENT_ONBOARDED",
        title: `${student.user.name} assigned to you`,
        linkUrl: `/admin/students/${id}`,
      });
    }

    return NextResponse.json({ student: { id, assignedCounsellorId } });
  } catch (error) {
    return errorResponse(error);
  }
}
