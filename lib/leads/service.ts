import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification, notifyPermissionHolders } from "@/lib/notifications/create";
import { userHasPermission } from "@/lib/auth/rbac";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { LeadStage } from "@/lib/generated/prisma/enums";
import { LeadConflictError, LeadNotFoundError, LeadValidationError } from "./errors";
import { recordLeadAttribution } from "@/lib/finance/marketingService";
import type { AttributionInput } from "@/lib/validation/leads";
import {
  canAutoAdvance,
  formatLeadNumber,
  legacyStatusFor,
  LEAD_STAGE_LABEL,
  phoneKey,
  stageForOutcome,
  type ActivityOutcomeKey,
  type LeadStageKey,
} from "./stages";

type Tx = Prisma.TransactionClient;
type Actor = { id: string };

// ---------------------------------------------------------------------------
// Stage engine
// ---------------------------------------------------------------------------

/**
 * Writes a stage change and its history row inside the caller's transaction.
 * `automatic` changes are filtered through canAutoAdvance (forward only,
 * never out of a terminal stage, never to LOST/CONVERTED); manual ones are
 * taken as given. Returns whether anything changed.
 */
export async function applyStage(
  tx: Tx,
  leadId: string,
  next: LeadStageKey,
  opts: { actorId: string | null; automatic: boolean; reason?: string },
): Promise<boolean> {
  const lead = await tx.counsellingRequest.findUnique({ where: { id: leadId }, select: { stage: true } });
  if (!lead) throw new LeadNotFoundError();
  const current = lead.stage as LeadStageKey;
  if (current === next) return false;
  if (opts.automatic && !canAutoAdvance(current, next)) return false;

  await tx.counsellingRequest.update({
    where: { id: leadId },
    data: {
      stage: next as LeadStage,
      stageChangedAt: new Date(),
      status: legacyStatusFor(next),
      ...(next === "LOST" ? { lostReason: opts.reason ?? null, nextFollowUpAt: null } : {}),
    },
  });
  await tx.leadStageEvent.create({
    data: {
      requestId: leadId,
      fromStage: current as LeadStage,
      toStage: next as LeadStage,
      automatic: opts.automatic,
      reason: opts.reason,
      actorId: opts.actorId,
    },
  });
  return true;
}

/** Manual stage change from the lead page. */
export async function changeStageManually(actor: Actor, leadId: string, stage: LeadStageKey, reason?: string) {
  if (stage === "CONVERTED") {
    throw new LeadValidationError("Use Convert to student — conversion creates or links the student record.");
  }
  const changed = await prisma.$transaction((tx) =>
    applyStage(tx, leadId, stage, { actorId: actor.id, automatic: false, reason }),
  );
  if (changed) {
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.LEAD_STAGE_CHANGED,
      resourceType: "CounsellingRequest",
      resourceId: leadId,
      metadata: { stage, reason },
    });
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Duplicate detection
// ---------------------------------------------------------------------------

/**
 * An open lead with the same phone (last 10 digits) or email. Converted,
 * archived and transferred leads don't count — a returning family after
 * conversion is a student matter, not a new lead.
 */
export async function findOpenDuplicate(args: { phone?: string | null; email?: string | null; excludeId?: string }) {
  const key = phoneKey(args.phone);
  const email = args.email?.trim().toLowerCase() || null;
  if (!key && !email) return null;
  const rows = await prisma.$queryRaw<{ id: string; leadNumber: number; studentName: string }[]>`
    SELECT "id", "leadNumber", "studentName"
      FROM "CounsellingRequest"
     WHERE "archivedAt" IS NULL
       AND "convertedStudentId" IS NULL
       AND (${args.excludeId ?? null}::text IS NULL OR "id" <> ${args.excludeId ?? null}::text)
       AND (
         (${key}::text IS NOT NULL AND RIGHT(regexp_replace("phone", '\\D', '', 'g'), 10) = ${key}::text)
         OR (${email}::text IS NOT NULL AND lower("email") = ${email}::text)
       )
     ORDER BY "createdAt" DESC
     LIMIT 1`;
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Website ingestion (public forms)
// ---------------------------------------------------------------------------

export type WebsiteLeadInput = {
  parentName?: string;
  studentName: string;
  relation?: string;
  email?: string | null;
  phone: string;
  whatsapp?: string | null;
  classBand?: string | null;
  board?: string | null;
  subjects?: string[];
  focusArea?: string | null;
  preferredTime?: string | null;
  message?: string | null;
  consentAt?: Date;
  consentSource?: string | null;
  source: string;
  sourceDetail?: string | null;
  leadType?: "PARENT" | "STUDENT" | "OTHER";
  /** Client-captured first-touch / UTM data. Stored best-effort for campaign ROI (lib/finance). */
  attribution?: AttributionInput;
};

/**
 * Saves a website form submission as a lead. A repeat submission from an open
 * lead's phone/email is appended to that lead's history (and surfaced for
 * follow-up) instead of creating a duplicate. Never throws on the dedupe path.
 */
export async function ingestWebsiteLead(input: WebsiteLeadInput): Promise<{ id: string; duplicate: boolean }> {
  const existing = await findOpenDuplicate({ phone: input.phone, email: input.email });
  if (existing) {
    await prisma.$transaction(async (tx) => {
      const system = await systemAuthorId(tx);
      if (system) {
        await tx.counsellingRequestActivity.create({
          data: {
            requestId: existing.id,
            authorId: system,
            outcome: "OTHER",
            note: `Submitted again via ${input.source}${input.subjects?.length ? ` (${input.subjects.join(", ")})` : ""}${
              input.message ? `: ${input.message.slice(0, 300)}` : ""
            }`,
          },
        });
      }
      await tx.counsellingRequest.update({
        where: { id: existing.id },
        data: {
          nextFollowUpAt: new Date(),
          ...(input.consentAt ? { consentAt: input.consentAt, consentSource: input.consentSource ?? input.source } : {}),
        },
      });
    });
    await notifyPermissionHolders("leads.read", {
      type: "GENERAL",
      title: `Returning lead: ${input.studentName} submitted again`,
      body: `Via ${input.source}${input.subjects?.length ? ` · ${input.subjects.join(", ")}` : ""}`,
      linkUrl: `/admin/leads/${existing.id}`,
    });
    await recordLeadAttribution(existing.id, input.attribution);
    return { id: existing.id, duplicate: true };
  }

  const created = await prisma.$transaction(async (tx) => {
    const lead = await tx.counsellingRequest.create({
      data: {
        parentName: input.parentName ?? "",
        studentName: input.studentName,
        relation: input.relation ?? "unknown",
        email: input.email?.toLowerCase() ?? null,
        phone: input.phone,
        whatsapp: input.whatsapp ?? null,
        classBand: input.classBand ?? null,
        board: input.board ?? null,
        subjects: input.subjects ?? [],
        focusArea: input.focusArea ?? null,
        preferredTime: input.preferredTime ?? null,
        message: input.message ?? null,
        consentAt: input.consentAt ?? null,
        consentSource: input.consentSource ?? null,
        source: input.source,
        sourceDetail: input.sourceDetail ?? null,
        leadType: input.leadType ?? (input.relation === "student" ? "STUDENT" : "PARENT"),
        stageChangedAt: new Date(),
      },
      select: { id: true },
    });
    await tx.leadStageEvent.create({
      data: { requestId: lead.id, toStage: "NEW_INQUIRY", automatic: true, reason: `Website: ${input.source}` },
    });
    return lead;
  });
  // Bell + toast for staff; the owner email is sent by the calling route.
  await notifyPermissionHolders("leads.read", {
    type: "GENERAL",
    title: `New lead: ${input.studentName}`,
    body: [input.classBand, input.subjects?.join(", "), `via ${input.source}`].filter(Boolean).join(" · "),
    linkUrl: `/admin/leads/${created.id}`,
  });
  await recordLeadAttribution(created.id, input.attribution);
  return { id: created.id, duplicate: false };
}

/**
 * Activity rows need an author. For website re-submissions we attribute them
 * to the oldest super admin rather than inventing a system user row.
 */
async function systemAuthorId(tx: Tx): Promise<string | null> {
  const admin = await tx.user.findFirst({
    where: { role: "SUPER_ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return admin?.id ?? null;
}

// ---------------------------------------------------------------------------
// Staff create / update
// ---------------------------------------------------------------------------

type LeadPatch = {
  parentName?: string;
  studentName?: string;
  relation?: string;
  email?: string | null;
  phone?: string;
  whatsapp?: string | null;
  leadType?: "PARENT" | "STUDENT" | "TEACHER" | "OTHER";
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  source?: string | null;
  communicationPreference?: string | null;
  preferredLanguage?: string | null;
  classBand?: string | null;
  board?: string | null;
  school?: string | null;
  subjects?: string[];
  learningGoals?: string | null;
  focusArea?: string | null;
  city?: string | null;
  country?: string | null;
  residency?: "INDIA" | "NRI" | "INTERNATIONAL" | null;
  timezone?: string | null;
  learningMode?: string | null;
  expectedStartDate?: Date | null;
  preferredSlots?: string[];
  preferredTime?: string | null;
  budget?: string | null;
  interestedPackageId?: string | null;
  selectedPackageId?: string | null;
  ebookDownloaded?: boolean;
  demoRequested?: boolean;
  message?: string | null;
  internalNotes?: string | null;
};

function toData(patch: LeadPatch, existing?: { ebookDownloadedAt: Date | null; demoRequestedAt: Date | null }) {
  const { ebookDownloaded, demoRequested, ...rest } = patch;
  const data: Prisma.CounsellingRequestUncheckedUpdateInput = {};
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) (data as Record<string, unknown>)[key] = value;
  }
  if (ebookDownloaded !== undefined) {
    data.ebookDownloadedAt = ebookDownloaded ? (existing?.ebookDownloadedAt ?? new Date()) : null;
  }
  if (demoRequested !== undefined) {
    data.demoRequestedAt = demoRequested ? (existing?.demoRequestedAt ?? new Date()) : null;
  }
  return data;
}

/** Stages implied by the lead's data after an edit, in funnel order. */
function impliedStages(lead: {
  classBand: string | null;
  subjects: string[];
  ebookDownloadedAt: Date | null;
  demoRequestedAt: Date | null;
  selectedPackageId: string | null;
}): LeadStageKey[] {
  const out: LeadStageKey[] = [];
  if (lead.classBand && lead.subjects.length > 0) out.push("REQUIREMENTS_COLLECTED");
  if (lead.ebookDownloadedAt) out.push("EBOOK_DOWNLOADED");
  if (lead.demoRequestedAt) out.push("DEMO_REQUESTED");
  if (lead.selectedPackageId) out.push("PACKAGE_SELECTED");
  return out;
}

/** The furthest stage the data implies; canAutoAdvance keeps it forward-only. */
async function advanceFromData(tx: Tx, leadId: string, actorId: string) {
  const lead = await tx.counsellingRequest.findUniqueOrThrow({
    where: { id: leadId },
    select: { classBand: true, subjects: true, ebookDownloadedAt: true, demoRequestedAt: true, selectedPackageId: true },
  });
  const stages = impliedStages(lead);
  const target = stages[stages.length - 1];
  if (target) await applyStage(tx, leadId, target, { actorId, automatic: true, reason: "Lead details updated" });
}

export async function createLeadManually(actor: Actor, input: LeadPatch & { studentName: string; phone: string; assignedCounselorId?: string | null; force?: boolean }) {
  if (!input.force) {
    const dup = await findOpenDuplicate({ phone: input.phone, email: input.email });
    if (dup) {
      throw new LeadConflictError(
        `${formatLeadNumber(dup.leadNumber)} (${dup.studentName}) already has this phone or email. Open it instead, or create anyway.`,
        dup.id,
      );
    }
  }
  if (input.assignedCounselorId) await assertCounselor(input.assignedCounselorId);

  const { assignedCounselorId, force: _force, ...patch } = input;
  void _force;
  const lead = await prisma.$transaction(async (tx) => {
    const created = await tx.counsellingRequest.create({
      data: {
        ...(toData(patch) as Prisma.CounsellingRequestUncheckedCreateInput),
        parentName: patch.parentName ?? "",
        studentName: patch.studentName,
        relation: patch.relation ?? (patch.leadType === "STUDENT" ? "student" : "parent"),
        phone: patch.phone,
        source: patch.source ?? "manual",
        stageChangedAt: new Date(),
        ...(assignedCounselorId ? { assignedCounselorId, assignedAt: new Date() } : {}),
      },
      select: { id: true },
    });
    await tx.leadStageEvent.create({
      data: { requestId: created.id, toStage: "NEW_INQUIRY", automatic: true, actorId: actor.id, reason: "Created by staff" },
    });
    if (assignedCounselorId) {
      await applyStage(tx, created.id, "ASSIGNED", { actorId: actor.id, automatic: true, reason: "Counsellor assigned" });
    }
    await advanceFromData(tx, created.id, actor.id);
    return created;
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.LEAD_CREATED,
    resourceType: "CounsellingRequest",
    resourceId: lead.id,
    metadata: { source: input.source ?? "manual", forced: Boolean(input.force) },
  });
  if (assignedCounselorId && assignedCounselorId !== actor.id) {
    await notifyAssigned(assignedCounselorId, lead.id, input.studentName);
  }
  return lead;
}

export async function updateLead(actor: Actor, leadId: string, patch: LeadPatch) {
  const existing = await prisma.counsellingRequest.findUnique({
    where: { id: leadId },
    select: { id: true, ebookDownloadedAt: true, demoRequestedAt: true, phone: true, email: true },
  });
  if (!existing) throw new LeadNotFoundError();

  if (patch.phone || patch.email) {
    const dup = await findOpenDuplicate({ phone: patch.phone, email: patch.email, excludeId: leadId });
    if (dup) {
      throw new LeadConflictError(
        `${formatLeadNumber(dup.leadNumber)} (${dup.studentName}) already uses that phone or email.`,
        dup.id,
      );
    }
  }
  if (patch.interestedPackageId) await assertPackage(patch.interestedPackageId);
  if (patch.selectedPackageId) await assertPackage(patch.selectedPackageId);

  const data = toData(patch, existing);
  await prisma.$transaction(async (tx) => {
    await tx.counsellingRequest.update({ where: { id: leadId }, data });
    await advanceFromData(tx, leadId, actor.id);
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.LEAD_UPDATED,
    resourceType: "CounsellingRequest",
    resourceId: leadId,
    metadata: { fields: Object.keys(patch) },
  });
}

async function assertPackage(id: string) {
  const pkg = await prisma.package.findUnique({ where: { id }, select: { id: true } });
  if (!pkg) throw new LeadValidationError("That package no longer exists.");
}

// ---------------------------------------------------------------------------
// Assignment
// ---------------------------------------------------------------------------

async function assertCounselor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
  if (!user || !(await userHasPermission(user, "leads.manage"))) {
    throw new LeadValidationError("That person can't own leads — they need the leads.manage permission.");
  }
}

async function notifyAssigned(counselorId: string, leadId: string, studentName: string) {
  await createNotification({
    userId: counselorId,
    type: "LEAD_ASSIGNED",
    title: `New lead assigned: ${studentName}`,
    linkUrl: `/admin/leads/${leadId}`,
    email: true,
  });
}

export async function assignCounselor(actor: Actor, leadId: string, counselorId: string | null) {
  const lead = await prisma.counsellingRequest.findUnique({
    where: { id: leadId },
    select: { id: true, assignedCounselorId: true, studentName: true },
  });
  if (!lead) throw new LeadNotFoundError();
  if (lead.assignedCounselorId === counselorId) return;
  if (counselorId) await assertCounselor(counselorId);

  await prisma.$transaction(async (tx) => {
    await tx.counsellingRequest.update({
      where: { id: leadId },
      data: { assignedCounselorId: counselorId, assignedAt: counselorId ? new Date() : null },
    });
    if (counselorId) {
      await applyStage(tx, leadId, "ASSIGNED", { actorId: actor.id, automatic: true, reason: "Counsellor assigned" });
    }
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.LEAD_ASSIGNED,
    resourceType: "CounsellingRequest",
    resourceId: leadId,
    metadata: { from: lead.assignedCounselorId, to: counselorId },
  });
  if (counselorId && counselorId !== actor.id) await notifyAssigned(counselorId, leadId, lead.studentName);
}

// ---------------------------------------------------------------------------
// Follow-up activity
// ---------------------------------------------------------------------------

export async function logLeadActivity(
  actor: Actor,
  leadId: string,
  input: { outcome: ActivityOutcomeKey; note?: string; nextFollowUpAt?: Date },
) {
  const lead = await prisma.counsellingRequest.findUnique({ where: { id: leadId }, select: { id: true, contactedAt: true } });
  if (!lead) throw new LeadNotFoundError();
  const implied = stageForOutcome(input.outcome);
  const contacted = implied !== null;

  const activity = await prisma.$transaction(async (tx) => {
    const row = await tx.counsellingRequestActivity.create({
      data: {
        requestId: leadId,
        authorId: actor.id,
        outcome: input.outcome,
        note: input.note,
        nextFollowUpAt: input.nextFollowUpAt,
      },
      include: { author: { select: { name: true } } },
    });
    await tx.counsellingRequest.update({
      where: { id: leadId },
      data: {
        nextFollowUpAt: input.nextFollowUpAt ?? null,
        ...(contacted && !lead.contactedAt ? { contactedAt: new Date() } : {}),
      },
    });
    if (implied) {
      await applyStage(tx, leadId, implied, {
        actorId: actor.id,
        automatic: true,
        reason: `Activity: ${input.outcome.toLowerCase().replace(/_/g, " ")}`,
      });
    }
    return row;
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.LEAD_ACTIVITY_LOGGED,
    resourceType: "CounsellingRequest",
    resourceId: leadId,
    metadata: { outcome: input.outcome, nextFollowUpAt: input.nextFollowUpAt?.toISOString() },
  });
  return activity;
}

// ---------------------------------------------------------------------------
// Send to Teacher Leads
// ---------------------------------------------------------------------------

/**
 * Moves an inquiry into the Teacher Leads funnel in one transaction: the
 * TeacherLead is created with a unique back-reference to its source, the
 * inquiry is archived (kept, with history) and both sides get an activity
 * row. If any step fails nothing is written, so the inquiry stays where it
 * was. A second click hits the unique source key and is reported, not
 * duplicated.
 */
export async function transferToTeacherLeads(actor: Actor, kind: "counselling" | "contact", id: string) {
  const source =
    kind === "counselling"
      ? await prisma.counsellingRequest.findUnique({
          where: { id },
          select: {
            id: true,
            leadNumber: true,
            studentName: true,
            parentName: true,
            email: true,
            phone: true,
            whatsapp: true,
            city: true,
            subjects: true,
            classBand: true,
            message: true,
            focusArea: true,
            source: true,
            convertedStudentId: true,
            teacherLead: { select: { id: true } },
          },
        })
      : null;
  const contact =
    kind === "contact"
      ? await prisma.contactMessage.findUnique({
          where: { id },
          select: { id: true, name: true, email: true, phone: true, message: true, reason: true, teacherLead: { select: { id: true } } },
        })
      : null;

  if (!source && !contact) throw new LeadNotFoundError("Inquiry not found");
  const existingTransfer = source?.teacherLead ?? contact?.teacherLead;
  if (existingTransfer) {
    throw new LeadConflictError("This inquiry is already in Teacher Leads.", existingTransfer.id);
  }
  if (source?.convertedStudentId) {
    throw new LeadConflictError("This lead was converted to a student and can't be moved to Teacher Leads.");
  }

  // The minimum a TeacherLead needs: name, email, phone (all required there).
  const name = source ? source.studentName || source.parentName : contact!.name;
  const email = source ? source.email : contact!.email;
  const phone = source ? source.phone : contact!.phone;
  const missing = [!name && "name", !email && "email", !(phone && phone.replace(/\D/g, "").length >= 7) && "phone"].filter(
    Boolean,
  );
  if (missing.length > 0) {
    throw new LeadValidationError(`Add the ${missing.join(" and ")} first — Teacher Leads needs it to send the application link.`);
  }

  const traceLabel = source ? formatLeadNumber(source.leadNumber) : `contact message ${contact!.id}`;
  const now = new Date();

  try {
    const teacherLead = await prisma.$transaction(async (tx) => {
      const created = await tx.teacherLead.create({
        data: {
          name: name!,
          email: email!.toLowerCase(),
          phone: phone!,
          whatsapp: source?.whatsapp ?? null,
          city: source?.city ?? null,
          source: `inquiry-transfer (${source?.source ?? "contact"})`,
          interestedSubjects: source?.subjects ?? [],
          interestedGrades: source?.classBand ? [source.classBand] : [],
          message: (source ? [source.focusArea, source.message] : [contact!.message]).filter(Boolean).join("\n\n") || null,
          ...(source ? { sourceCounsellingRequestId: source.id } : { sourceContactMessageId: contact!.id }),
        },
        select: { id: true },
      });
      await tx.teacherLeadActivity.create({
        data: {
          leadId: created.id,
          authorId: actor.id,
          outcome: "OTHER",
          note: `Transferred from ${traceLabel} in Inquiry Management.`,
        },
      });
      if (source) {
        await tx.counsellingRequest.update({
          where: { id: source.id },
          data: { transferredAt: now, archivedAt: now, leadType: "TEACHER", nextFollowUpAt: null },
        });
        await tx.counsellingRequestActivity.create({
          data: { requestId: source.id, authorId: actor.id, outcome: "OTHER", note: "Sent to Teacher Leads." },
        });
      } else {
        await tx.contactMessage.update({
          where: { id: contact!.id },
          data: { transferredAt: now, archivedAt: now, status: "CLOSED", nextFollowUpAt: null },
        });
        await tx.contactMessageActivity.create({
          data: { messageId: contact!.id, authorId: actor.id, outcome: "OTHER", note: "Sent to Teacher Leads." },
        });
      }
      return created;
    });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.LEAD_TRANSFERRED_TO_TEACHER_LEADS,
      resourceType: source ? "CounsellingRequest" : "ContactMessage",
      resourceId: id,
      metadata: { teacherLeadId: teacherLead.id },
    });
    return teacherLead;
  } catch (error) {
    // Two concurrent clicks: the second loses on the unique source key.
    if ((error as { code?: string }).code === "P2002") {
      throw new LeadConflictError("This inquiry is already in Teacher Leads.");
    }
    throw error;
  }
}

export { LEAD_STAGE_LABEL };
