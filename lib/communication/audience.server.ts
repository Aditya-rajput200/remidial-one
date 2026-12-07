import "server-only";
import { prisma } from "@/lib/db/prisma";
import { humanize, type CommAudienceKey, type ContactType } from "@/lib/communication/constants";
import { matchesFilter, type ContactFields, type FilterGroup } from "@/lib/communication/filters";
import type { VariableValues } from "@/lib/communication/variables";
import { PLATFORM_TIMEZONE } from "@/lib/time/platform";

/**
 * Live audience resolution from the existing CRM tables — nothing is copied
 * into a contact table. Each AudienceContact is one *recipient*: a student
 * with two linked parents can yield up to three (student + parents), all
 * sharing the student's `entityId`.
 */
export type AudienceContact = {
  contactType: ContactType;
  /** Unique per recipient within an audience (used by CampaignRecipient). */
  contactId: string;
  /** The underlying CRM record (lead / student / teacher lead / mentor profile). */
  entityId: string;
  email: string | null;
  name: string;
  phone: string | null;
  /** One-line context for pickers ("Class 8 · CBSE · Demo booked"). */
  subtitle: string;
  fields: ContactFields;
  vars: VariableValues;
};

export type RecipientRole = "STUDENT" | "PARENT" | "BOTH";

export type AudienceConfig = {
  mode: "ALL" | "SELECTED" | "FILTERED";
  filter?: FilterGroup | null;
  /** entityIds picked by hand (SELECTED), or narrowing a FILTERED set. */
  selectedIds?: string[];
  /** Existing Students only. */
  recipientRole?: RecipientRole;
};

type LoadOptions = { entityIds?: string[]; recipientRole?: RecipientRole; now?: Date };

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

function money(minor: number | null | undefined, currency = "INR"): string | null {
  if (minor === null || minor === undefined) return null;
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

function demoParts(at: Date | null | undefined): { date: string | null; time: string | null } {
  if (!at) return { date: null, time: null };
  const date = at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: PLATFORM_TIMEZONE });
  const time = at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: PLATFORM_TIMEZONE }) + " IST";
  return { date, time };
}

function sourceLabel(source: string | null): string | null {
  if (!source) return null;
  if (source.startsWith("inline:")) return "Website";
  if (source.startsWith("campaign:")) return `Campaign: ${source.slice(9)}`;
  return humanize(source);
}

async function loadLeads(opts: LoadOptions): Promise<AudienceContact[]> {
  const now = opts.now ?? new Date();
  const leads = await prisma.counsellingRequest.findMany({
    where: { archivedAt: null, ...(opts.entityIds ? { id: { in: opts.entityIds } } : {}) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      leadNumber: true,
      parentName: true,
      studentName: true,
      email: true,
      phone: true,
      classBand: true,
      board: true,
      stage: true,
      leadType: true,
      priority: true,
      source: true,
      subjects: true,
      createdAt: true,
      contactedAt: true,
      assignedCounselorId: true,
      assignedCounselor: { select: { name: true } },
      activities: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      demos: {
        where: { status: "SCHEDULED", scheduledAt: { gte: now } },
        select: { scheduledAt: true },
        orderBy: { scheduledAt: "asc" },
        take: 1,
      },
    },
  });
  return leads.map((l) => {
    const lastActivity = l.activities[0]?.createdAt ?? null;
    const lastFollowUp = [lastActivity, l.contactedAt].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null;
    const demo = demoParts(l.demos[0]?.scheduledAt);
    const leadName = l.leadType === "STUDENT" ? l.studentName || l.parentName : l.parentName || l.studentName;
    return {
      contactType: "LEAD" as const,
      contactId: l.id,
      entityId: l.id,
      email: l.email,
      name: leadName,
      phone: l.phone,
      subtitle: [`L-${String(l.leadNumber).padStart(5, "0")}`, l.classBand, l.board, humanize(l.stage)].filter(Boolean).join(" · "),
      fields: {
        stage: l.stage,
        source: l.source,
        assigned_counsellor: l.assignedCounselorId,
        class: l.classBand,
        board: l.board,
        lead_type: l.leadType,
        priority: l.priority,
        subjects: l.subjects,
        registered_at: iso(l.createdAt),
        last_follow_up: iso(lastFollowUp),
        has_demo: l.demos.length > 0,
      },
      vars: {
        lead_name: leadName,
        lead_email: l.email,
        lead_phone: l.phone,
        lead_source: sourceLabel(l.source),
        lead_status: humanize(l.stage),
        assigned_counsellor: l.assignedCounselor?.name ?? null,
        student_name: l.studentName,
        parent_name: l.parentName,
        class_name: l.classBand,
        board: l.board,
        demo_date: demo.date,
        demo_time: demo.time,
      },
    };
  });
}

async function loadStudents(opts: LoadOptions): Promise<AudienceContact[]> {
  const role = opts.recipientRole ?? "STUDENT";
  const students = await prisma.studentProfile.findMany({
    where: { onboardedAt: { not: null }, ...(opts.entityIds ? { id: { in: opts.entityIds } } : {}) },
    orderBy: { onboardedAt: "desc" },
    select: {
      id: true,
      studentCode: true,
      grade: true,
      board: true,
      phone: true,
      onboardedAt: true,
      assignedCounsellorId: true,
      assignedCounsellor: { select: { name: true } },
      user: { select: { name: true, email: true, status: true } },
      parentLinks: {
        where: { status: "APPROVED" },
        select: { parent: { select: { id: true, phone: true, user: { select: { name: true, email: true, status: true } } } } },
      },
      packages: {
        where: { status: { in: ["ACTIVE", "AWAITING_PAYMENT"] } },
        orderBy: { createdAt: "desc" },
        select: {
          name: true,
          status: true,
          validUntil: true,
          priceMinor: true,
          currency: true,
          payments: {
            where: { status: { in: ["CREATED", "PENDING"] }, providerLinkUrl: { not: null } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { providerLinkUrl: true, amountMinor: true, currency: true },
          },
        },
      },
    },
  });

  const out: AudienceContact[] = [];
  for (const s of students) {
    const active = s.packages.filter((p) => p.status === "ACTIVE");
    const awaiting = s.packages.filter((p) => p.status === "AWAITING_PAYMENT");
    const pendingPayment = awaiting.flatMap((p) => p.payments)[0];
    const expiries = active.map((p) => p.validUntil).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime());
    const parents = s.parentLinks.map((l) => l.parent);
    const fields: ContactFields = {
      class: s.grade,
      board: s.board,
      package: [...new Set(s.packages.map((p) => p.name))],
      account_status: s.user.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
      enrolled_at: iso(s.onboardedAt),
      has_active_package: active.length > 0,
      payment_pending: awaiting.length > 0,
      package_expires_at: iso(expiries[0]),
      assigned_counsellor: s.assignedCounsellorId,
    };
    const baseVars: VariableValues = {
      student_name: s.user.name,
      student_id: s.studentCode,
      parent_name: parents[0]?.user.name ?? null,
      class_name: s.grade,
      board: s.board,
      package_name: (active[0] ?? awaiting[0])?.name ?? null,
      fee_amount: pendingPayment
        ? money(pendingPayment.amountMinor, pendingPayment.currency)
        : awaiting[0]
          ? money(awaiting[0].priceMinor, awaiting[0].currency)
          : null,
      payment_link: pendingPayment?.providerLinkUrl ?? null,
      assigned_counsellor: s.assignedCounsellor?.name ?? null,
    };
    const subtitle = [s.studentCode, s.grade, s.board, (active[0] ?? awaiting[0])?.name].filter(Boolean).join(" · ");
    if (role === "STUDENT" || role === "BOTH") {
      out.push({
        contactType: "STUDENT",
        contactId: s.id,
        entityId: s.id,
        email: s.user.email,
        name: s.user.name,
        phone: s.phone,
        subtitle,
        fields,
        vars: baseVars,
      });
    }
    if (role === "PARENT" || role === "BOTH") {
      for (const p of parents) {
        out.push({
          contactType: "PARENT",
          contactId: `${s.id}:${p.id}`,
          entityId: s.id,
          email: p.user.email,
          name: p.user.name,
          phone: p.phone,
          subtitle: `Parent of ${s.user.name}${subtitle ? ` · ${subtitle}` : ""}`,
          fields,
          vars: { ...baseVars, parent_name: p.user.name },
        });
      }
    }
  }
  return out;
}

const PRE_ONBOARD = ["APPLICATION", "UNDER_REVIEW", "NEEDS_CORRECTION", "VERIFIED", "REJECTED"] as const;

async function loadTeachers(opts: LoadOptions): Promise<AudienceContact[]> {
  const [leads, applicants] = await Promise.all([
    prisma.teacherLead.findMany({
      where: { mentorProfileId: null, ...(opts.entityIds ? { id: { in: opts.entityIds } } : {}) },
      orderBy: { createdAt: "desc" },
      select: { id: true, leadCode: true, name: true, email: true, phone: true, status: true, interestedSubjects: true, createdAt: true, city: true },
    }),
    prisma.mentorProfile.findMany({
      where: {
        onboardedAt: null,
        status: { in: [...PRE_ONBOARD] },
        ...(opts.entityIds ? { id: { in: opts.entityIds } } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        teacherCode: true,
        status: true,
        phone: true,
        highestQualification: true,
        degree: true,
        qualifications: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
        subjects: { select: { name: true } },
      },
    }),
  ]);
  const out: AudienceContact[] = leads.map((l) => ({
    contactType: "TEACHER_LEAD",
    contactId: l.id,
    entityId: l.id,
    email: l.email,
    name: l.name,
    phone: l.phone,
    subtitle: [l.leadCode, "Teacher lead", humanize(l.status), l.city].filter(Boolean).join(" · "),
    fields: { status: l.status, record: "LEAD", qualification: null, subjects: l.interestedSubjects, registered_at: iso(l.createdAt) },
    vars: {
      teacher_name: l.name,
      teacher_id: l.leadCode,
      teacher_email: l.email,
      teacher_phone: l.phone,
      qualification: null,
      onboarding_status: humanize(l.status),
    },
  }));
  for (const m of applicants) {
    const qualification = m.highestQualification || m.degree || m.qualifications || null;
    out.push({
      contactType: "TEACHER",
      contactId: m.id,
      entityId: m.id,
      email: m.user.email,
      name: m.user.name,
      phone: m.phone,
      subtitle: [m.teacherCode, "Applicant", humanize(m.status), qualification].filter(Boolean).join(" · "),
      fields: { status: m.status, record: "APPLICANT", qualification, subjects: m.subjects.map((s) => s.name), registered_at: iso(m.createdAt) },
      vars: {
        teacher_name: m.user.name,
        teacher_id: m.teacherCode,
        teacher_email: m.user.email,
        teacher_phone: m.phone,
        qualification,
        onboarding_status: humanize(m.status),
      },
    });
  }
  return out;
}

async function loadOnboardedTeachers(opts: LoadOptions): Promise<AudienceContact[]> {
  const mentors = await prisma.mentorProfile.findMany({
    where: {
      OR: [{ onboardedAt: { not: null } }, { status: { in: ["ACTIVE", "SUSPENDED"] } }],
      ...(opts.entityIds ? { id: { in: opts.entityIds } } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      teacherCode: true,
      status: true,
      phone: true,
      highestQualification: true,
      degree: true,
      qualifications: true,
      onboardedAt: true,
      user: { select: { name: true, email: true, status: true } },
      subjects: { select: { name: true } },
      requirements: { where: { status: "ACTIVE" }, select: { studentId: true } },
    },
  });
  return mentors.map((m) => {
    const qualification = m.highestQualification || m.degree || m.qualifications || null;
    const students = new Set(m.requirements.map((r) => r.studentId)).size;
    const onboarding = m.onboardedAt ? "Onboarded" : humanize(m.status);
    return {
      contactType: "TEACHER" as const,
      contactId: m.id,
      entityId: m.id,
      email: m.user.email,
      name: m.user.name,
      phone: m.phone,
      subtitle: [m.teacherCode, humanize(m.status), `${students} student${students === 1 ? "" : "s"}`].filter(Boolean).join(" · "),
      fields: {
        onboarding_status: m.onboardedAt ? "ONBOARDED" : "PENDING",
        verification_status: m.status,
        account_status: m.status === "ACTIVE" && m.user.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
        assigned_students: students,
        subjects: m.subjects.map((s) => s.name),
        onboarded_at: iso(m.onboardedAt),
      },
      vars: {
        teacher_name: m.user.name,
        teacher_id: m.teacherCode,
        teacher_email: m.user.email,
        teacher_phone: m.phone,
        qualification,
        onboarding_status: onboarding,
      },
    };
  });
}

export async function loadAudienceContacts(audience: CommAudienceKey, opts: LoadOptions = {}): Promise<AudienceContact[]> {
  if (opts.entityIds && opts.entityIds.length === 0) return [];
  switch (audience) {
    case "LEADS":
      return loadLeads(opts);
    case "STUDENTS":
      return loadStudents(opts);
    case "TEACHERS":
      return loadTeachers(opts);
    case "ONBOARDED_TEACHERS":
      return loadOnboardedTeachers(opts);
  }
}

/** Applies an AudienceConfig (mode / filter / hand-picked ids) to an audience. */
export async function resolveAudience(audience: CommAudienceKey, config: AudienceConfig, now = new Date()): Promise<AudienceContact[]> {
  const selected = config.selectedIds?.length ? config.selectedIds : undefined;
  if (config.mode === "SELECTED" && !selected) return [];
  const contacts = await loadAudienceContacts(audience, {
    entityIds: config.mode === "SELECTED" ? selected : undefined,
    recipientRole: config.recipientRole,
    now,
  });
  if (config.mode === "FILTERED") {
    const narrowed = selected ? new Set(selected) : null;
    return contacts.filter((c) => matchesFilter(c.fields, config.filter, now) && (!narrowed || narrowed.has(c.entityId)));
  }
  return contacts;
}

/** Dynamic option lists for the filter builder. */
export async function audienceFilterOptions() {
  const [counsellors, sources, subjects, packages, leadBoards, studentBoards, leadClasses, studentClasses, quals] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ["COUNSELOR", "ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"] }, status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.counsellingRequest.findMany({ where: { source: { not: null } }, distinct: ["source"], select: { source: true }, take: 200 }),
    prisma.subject.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
    prisma.studentPackage.findMany({ distinct: ["name"], select: { name: true }, take: 200 }),
    prisma.counsellingRequest.findMany({ where: { board: { not: null } }, distinct: ["board"], select: { board: true }, take: 100 }),
    prisma.studentProfile.findMany({ where: { board: { not: null } }, distinct: ["board"], select: { board: true }, take: 100 }),
    prisma.counsellingRequest.findMany({ where: { classBand: { not: null } }, distinct: ["classBand"], select: { classBand: true }, take: 100 }),
    prisma.studentProfile.findMany({ where: { grade: { not: null } }, distinct: ["grade"], select: { grade: true }, take: 100 }),
    prisma.mentorProfile.findMany({ where: { highestQualification: { not: null } }, distinct: ["highestQualification"], select: { highestQualification: true }, take: 100 }),
  ]);
  const list = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v && v.trim() !== ""))].sort().map((v) => ({ value: v, label: v }));
  return {
    counsellors: counsellors.map((c) => ({ value: c.id, label: c.name })),
    leadSources: [...new Set(sources.map((s) => s.source).filter((s): s is string => !!s))].sort().map((s) => ({ value: s, label: sourceLabel(s) ?? s })),
    subjects: list(subjects.map((s) => s.name)),
    packages: list(packages.map((p) => p.name)),
    boards: list([...leadBoards.map((b) => b.board), ...studentBoards.map((b) => b.board)]),
    classes: list([...leadClasses.map((c) => c.classBand), ...studentClasses.map((c) => c.grade)]),
    qualifications: list(quals.map((q) => q.highestQualification)),
  };
}

