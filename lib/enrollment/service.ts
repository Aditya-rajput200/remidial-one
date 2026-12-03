import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { sendOwnerAlert } from "@/lib/notifications/ownerAlerts";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { counsellingRequestConfirmationEmail, ownerAlertEmail } from "@/lib/email/templates";
import { forwardLeadToCrm } from "@/lib/integrations/crmWebhook";
import { applyStage } from "@/lib/leads/service";
import { LeadValidationError } from "@/lib/leads/errors";
import { formatLeadNumber, phoneKey } from "@/lib/leads/stages";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { EnrollmentInput } from "@/lib/validation/enrollment";
import { enrollmentBootstrap } from "./settings";
import type { EnrollmentPlan } from "./config";

/**
 * Public enrollment (/enroll, the brochure QR code, the website CTA) → the
 * one lead table (CounsellingRequest). No second student record: the lead is
 * the student's CRM record until a counsellor converts it, which creates the
 * real student account and its A01-style student ID.
 */

type Tx = Prisma.TransactionClient;

const ci = (s: string) => s.trim().toLowerCase();

/**
 * The open lead for this child: same phone (last 10 digits) or email, AND the
 * same student name. Matching on the name too keeps siblings apart — one
 * parent phone with two children is two leads, each with its own demo
 * allowance — while a family filling the form twice lands on one lead.
 */
async function findEnrollmentDuplicate(input: { phone: string; email: string; studentName: string }) {
  const key = phoneKey(input.phone);
  const email = ci(input.email);
  const name = ci(input.studentName).replace(/\s+/g, " ");
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "CounsellingRequest"
     WHERE "archivedAt" IS NULL
       AND "convertedStudentId" IS NULL
       AND (
         (${key}::text IS NOT NULL AND RIGHT(regexp_replace("phone", '\\D', '', 'g'), 10) = ${key}::text)
         OR lower("email") = ${email}
       )
       AND regexp_replace(lower(trim("studentName")), '\\s+', ' ', 'g') = ${name}
     ORDER BY "createdAt" DESC
     LIMIT 1`;
  return rows[0] ?? null;
}

async function systemAuthorId(tx: Tx): Promise<string | null> {
  const admin = await tx.user.findFirst({ where: { role: "SUPER_ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return admin?.id ?? null;
}

type Resolved = {
  input: EnrollmentInput;
  groupLabel: string;
  board: string;
  subjects: string[];
  plan: EnrollmentPlan | null;
  timeBandLabels: string[];
};

/** Re-checks every choice against the live admin config. */
async function resolveChoices(input: EnrollmentInput): Promise<Resolved> {
  const boot = await enrollmentBootstrap();
  const o = boot.options;
  const group = o.classGroups.find((g) => g.key === input.classGroup);
  if (!group) throw new LeadValidationError("That class group isn't offered any more. Please choose again.");
  if (input.studentClass < group.gradeFrom || input.studentClass > group.gradeTo) {
    throw new LeadValidationError(`Class ${input.studentClass} isn't in ${group.label}. Go back and pick the right group.`);
  }

  let plan: EnrollmentPlan | null = null;
  if (input.planCode) {
    plan = (boot.plansByGroup[group.key] ?? []).find((p) => p.code === input.planCode) ?? null;
    if (!plan) throw new LeadValidationError("That plan isn't available for this class any more. Please choose again.");
  }

  const boardMatch = o.boards.find((b) => ci(b) === ci(input.board));
  if (!boardMatch) throw new LeadValidationError("Please choose a board from the list.");
  const board = ci(boardMatch) === "other" && input.boardOther ? `Other: ${input.boardOther}` : boardMatch;

  const subjects = input.subjects.map((s) => o.subjects.find((x) => ci(x) === ci(s)));
  if (subjects.some((s) => !s)) throw new LeadValidationError("One of the subjects isn't offered. Please choose again.");

  if (!o.classesPerWeek.includes(input.classesPerWeek)) throw new LeadValidationError("Please choose classes per week from the list.");
  if (input.preferredDays.some((d) => !o.days.includes(d))) throw new LeadValidationError("Please choose days from the list.");
  const bands = input.preferredTimeBands.map((k) => o.timeBands.find((b) => b.key === k));
  if (bands.some((b) => !b)) throw new LeadValidationError("Please choose a time of day from the list.");
  if (!o.modes.includes(input.learningMode)) throw new LeadValidationError("That learning mode isn't offered.");
  if (input.academicPerformance && !o.performanceLevels.includes(input.academicPerformance)) {
    throw new LeadValidationError("Please choose current performance from the list.");
  }

  return {
    input,
    groupLabel: group.label,
    board,
    subjects: Array.from(new Set(subjects as string[])),
    plan,
    timeBandLabels: bands.map((b) => `${b!.label} (${b!.hint})`),
  };
}

function planSnapshot(plan: EnrollmentPlan | null, groupLabel: string) {
  if (!plan) return null;
  return {
    planId: plan.id,
    code: plan.code,
    name: plan.name,
    classGroupLabel: groupLabel,
    rateMinor: plan.rateMinor,
    rateMaxMinor: plan.rateMaxMinor,
    currency: plan.currency,
    feeLabel: plan.feeLabel,
    selectedAt: new Date().toISOString(),
  };
}

function summaryLines(r: Resolved): string[] {
  const i = r.input;
  return [
    `Class ${i.studentClass} (${r.groupLabel}), ${r.board}`,
    `Subjects: ${r.subjects.join(", ")}`,
    `Plan: ${r.plan ? r.plan.name : "not chosen — counsellor to recommend"}`,
    `Weekly: ${i.classesPerWeek}/week · ${i.preferredDays.join(", ")} · ${r.timeBandLabels.join(", ")} · ${i.learningMode}`,
    i.academicPerformance ? `Performance: ${i.academicPerformance}` : "",
    i.learningChallenges ? `Challenges: ${i.learningChallenges}` : "",
    i.academicGoals ? `Goals: ${i.academicGoals}` : "",
    `Student: ${i.studentName}, born ${i.studentDob}${i.school ? `, ${i.school}` : ""}`,
    `Parent: ${i.parentName} · ${i.phone}${i.whatsapp ? ` · WA ${i.whatsapp}` : ""} · ${i.email} · ${i.city}, ${i.state}`,
  ].filter(Boolean);
}

export type EnrollmentResult = { leadId: string; leadNumber: number; duplicate: boolean };

export async function submitEnrollment(input: EnrollmentInput): Promise<EnrollmentResult> {
  const r = await resolveChoices(input);
  const source = `enroll:${input.source}`;
  const snapshot = planSnapshot(r.plan, r.groupLabel);
  const now = new Date();
  const studentDob = new Date(`${input.studentDob}T00:00:00Z`);

  // Preferences the family just chose: always the latest answer.
  const enrollmentFields = {
    classGroup: input.classGroup,
    classesPerWeek: input.classesPerWeek,
    preferredDays: input.preferredDays,
    preferredTimeBands: input.preferredTimeBands,
    preferredTime: r.timeBandLabels.join(", "),
    learningMode: input.learningMode,
    academicPerformance: input.academicPerformance,
    learningChallenges: input.learningChallenges,
    enrollmentSubmittedAt: now,
    ...(snapshot ? { selectedPlan: snapshot as unknown as Prisma.InputJsonValue } : {}),
  };

  const existing = await findEnrollmentDuplicate({ phone: input.phone, email: input.email, studentName: input.studentName });

  const lead = await prisma.$transaction(async (tx) => {
    let id: string;
    if (existing) {
      const cur = await tx.counsellingRequest.findUniqueOrThrow({ where: { id: existing.id } });
      // Identity/contact fields: fill blanks only — a public form must not be
      // able to overwrite what a counsellor has already confirmed.
      const blank = <T,>(current: T | null | undefined | "", next: T) => (current === null || current === undefined || current === "" ? next : undefined);
      await tx.counsellingRequest.update({
        where: { id: cur.id },
        data: {
          ...enrollmentFields,
          parentName: blank(cur.parentName, input.parentName),
          email: blank(cur.email, input.email),
          whatsapp: blank(cur.whatsapp, input.whatsapp ?? null) ?? undefined,
          classBand: blank(cur.classBand, `Class ${input.studentClass}`),
          board: blank(cur.board, r.board),
          school: blank(cur.school, input.school) ?? undefined,
          city: blank(cur.city, input.city),
          state: blank(cur.state, input.state),
          studentDob: cur.studentDob ? undefined : studentDob,
          learningGoals: blank(cur.learningGoals, input.academicGoals) ?? undefined,
          subjects: Array.from(new Set([...cur.subjects, ...r.subjects])),
          nextFollowUpAt: now,
        },
      });
      id = cur.id;
    } else {
      const created = await tx.counsellingRequest.create({
        data: {
          ...enrollmentFields,
          parentName: input.parentName,
          studentName: input.studentName,
          relation: "parent",
          email: input.email,
          phone: input.phone,
          whatsapp: input.whatsapp ?? null,
          classBand: `Class ${input.studentClass}`,
          board: r.board,
          school: input.school,
          subjects: r.subjects,
          learningGoals: input.academicGoals,
          focusArea: input.learningChallenges ? input.learningChallenges.slice(0, 200) : null,
          city: input.city,
          state: input.state,
          country: "India",
          studentDob,
          source,
          sourceDetail: input.sourceDetail,
          leadType: "PARENT",
          stageChangedAt: now,
          communicationPreference: input.whatsapp ? "WHATSAPP" : "CALL",
        },
        select: { id: true },
      });
      await tx.leadStageEvent.create({
        data: { requestId: created.id, toStage: "NEW_INQUIRY", automatic: true, reason: `Website: ${source}` },
      });
      id = created.id;
    }

    const author = await systemAuthorId(tx);
    if (author) {
      await tx.counsellingRequestActivity.create({
        data: {
          requestId: id,
          authorId: author,
          outcome: "OTHER",
          note: `${existing ? "Enrollment form submitted again" : "Enrollment form submitted"} (${source})\n${summaryLines(r).join("\n")}`,
        },
      });
    }
    await applyStage(tx, id, "REQUIREMENTS_COLLECTED", {
      actorId: null,
      automatic: true,
      reason: `Enrollment form${r.plan ? ` · ${r.plan.name} chosen` : ""}`,
    });
    return tx.counsellingRequest.findUniqueOrThrow({ where: { id }, select: { id: true, leadNumber: true } });
  });

  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.ENROLLMENT_SUBMITTED,
    resourceType: "CounsellingRequest",
    resourceId: lead.id,
    metadata: { source, duplicate: Boolean(existing), classGroup: input.classGroup, plan: r.plan?.code ?? null, bookDemo: input.bookDemo },
  });

  // Staff + owner + family. All best-effort: the lead is already saved.
  await notifyPermissionHolders("leads.read", {
    type: "GENERAL",
    title: `${existing ? "Returning" : "New"} enrollment: ${input.studentName}`,
    body: [`Class ${input.studentClass}`, r.subjects.join(", "), r.plan?.name, `via ${source}`].filter(Boolean).join(" · "),
    linkUrl: `/admin/leads/${lead.id}`,
  });
  await sendOwnerAlert(
    "STUDENT_LEAD",
    ownerAlertEmail({
      title: `${existing ? "Returning" : "New"} enrollment: ${input.studentName}`,
      intro: `Submitted through the enrollment form (${source}).`,
      facts: [
        ["Lead", formatLeadNumber(lead.leadNumber)],
        ["Parent", input.parentName],
        ["Phone", input.phone],
        ["Email", input.email],
        ["Class", `Class ${input.studentClass} · ${r.board}`],
        ["Subjects", r.subjects.join(", ")],
        ["Plan", r.plan?.name ?? "Not chosen"],
        ["Weekly", `${input.classesPerWeek}/week`],
        ["City", `${input.city}, ${input.state}`],
      ],
      actionLabel: "Open lead",
      actionUrl: appUrl(`/admin/leads/${lead.id}`),
    }),
  );
  if (!existing) {
    const mail = counsellingRequestConfirmationEmail({ parentName: input.parentName, studentName: input.studentName });
    await sendEmail({ to: input.email, subject: mail.subject, html: mail.html });
  }
  await forwardLeadToCrm({
    formName: `enroll:${input.source}`,
    studentName: input.studentName,
    parentName: input.parentName,
    email: input.email,
    phone: input.phone,
    whatsapp: input.whatsapp ?? undefined,
    className: `Class ${input.studentClass}`,
    board: r.board,
    subjectsInterested: r.subjects,
    learningRequirements: summaryLines(r).join(" — "),
    city: input.city,
    source,
    submittedAt: now.toISOString(),
  });

  return { leadId: lead.id, leadNumber: lead.leadNumber, duplicate: Boolean(existing) };
}
