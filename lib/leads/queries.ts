import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { LEAD_STAGES, type LeadStageKey } from "./stages";

export type LeadListFilters = {
  q?: string;
  view?: "active" | "converted" | "lost" | "archived" | "all";
  stage?: LeadStageKey;
  leadType?: string;
  priority?: string;
  counselor?: string; // "mine" | "unassigned" | userId
  source?: string;
  demo?: "none" | "booked" | "completed";
  ebook?: "yes" | "no";
  followUp?: "overdue" | "today";
  sort?: "newest" | "oldest" | "followUp" | "priority" | "number";
  limit: number;
  offset: number;
};

export function parseLeadFilters(sp: URLSearchParams, pagination: { limit: number; offset: number }): LeadListFilters {
  const pick = <T extends string>(key: string, allowed: readonly T[]) => {
    const v = sp.get(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
  };
  return {
    q: sp.get("q")?.trim() || undefined,
    view: pick("view", ["active", "converted", "lost", "archived", "all"] as const) ?? "active",
    stage: pick("stage", LEAD_STAGES),
    leadType: pick("leadType", ["PARENT", "STUDENT", "TEACHER", "OTHER"] as const),
    priority: pick("priority", ["LOW", "MEDIUM", "HIGH", "URGENT"] as const),
    counselor: sp.get("counselor") || undefined,
    source: sp.get("source")?.trim() || undefined,
    demo: pick("demo", ["none", "booked", "completed"] as const),
    ebook: pick("ebook", ["yes", "no"] as const),
    followUp: pick("followUp", ["overdue", "today"] as const),
    sort: pick("sort", ["newest", "oldest", "followUp", "priority", "number"] as const) ?? "newest",
    ...pagination,
  };
}

export function buildLeadWhere(f: LeadListFilters, viewerId: string): Prisma.CounsellingRequestWhereInput {
  const and: Prisma.CounsellingRequestWhereInput[] = [];

  switch (f.view) {
    case "active":
      and.push({ archivedAt: null, stage: { notIn: ["CONVERTED", "LOST"] } });
      break;
    case "converted":
      and.push({ stage: "CONVERTED" });
      break;
    case "lost":
      and.push({ archivedAt: null, stage: "LOST" });
      break;
    case "archived":
      and.push({ archivedAt: { not: null } });
      break;
    default:
      break;
  }

  if (f.stage) and.push({ stage: f.stage });
  if (f.leadType) and.push({ leadType: f.leadType as Prisma.EnumLeadTypeFilter["equals"] });
  if (f.priority) and.push({ priority: f.priority as Prisma.EnumPriorityLevelFilter["equals"] });
  if (f.counselor === "mine") and.push({ assignedCounselorId: viewerId });
  else if (f.counselor === "unassigned") and.push({ assignedCounselorId: null });
  else if (f.counselor) and.push({ assignedCounselorId: f.counselor });
  if (f.source) and.push({ source: { startsWith: f.source, mode: "insensitive" } });
  if (f.ebook === "yes") and.push({ ebookDownloadedAt: { not: null } });
  if (f.ebook === "no") and.push({ ebookDownloadedAt: null });
  if (f.demo === "none") and.push({ demos: { none: {} } });
  if (f.demo === "booked") and.push({ demos: { some: { status: "SCHEDULED" } } });
  if (f.demo === "completed") and.push({ demos: { some: { status: "COMPLETED" } } });

  const now = new Date();
  if (f.followUp === "overdue") and.push({ nextFollowUpAt: { lt: now } });
  if (f.followUp === "today") {
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    and.push({ nextFollowUpAt: { lte: end } });
  }

  if (f.q) {
    const q = f.q;
    const numeric = /^l-?0*(\d+)$/i.exec(q)?.[1] ?? (/^\d{1,6}$/.test(q) ? q : null);
    const digits = q.replace(/\D/g, "");
    and.push({
      OR: [
        { studentName: { contains: q, mode: "insensitive" } },
        { parentName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-10) } }] : []),
        { city: { contains: q, mode: "insensitive" } },
        ...(numeric ? [{ leadNumber: Number(numeric) }] : []),
      ],
    });
  }

  return and.length ? { AND: and } : {};
}

function orderFor(sort: LeadListFilters["sort"]): Prisma.CounsellingRequestOrderByWithRelationInput[] {
  switch (sort) {
    case "oldest":
      return [{ createdAt: "asc" }];
    case "followUp":
      return [{ nextFollowUpAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }];
    case "priority":
      // Enum order is LOW..URGENT, so desc puts URGENT first.
      return [{ priority: "desc" }, { createdAt: "desc" }];
    case "number":
      return [{ leadNumber: "desc" }];
    default:
      return [{ createdAt: "desc" }];
  }
}

export const leadListSelect = {
  id: true,
  leadNumber: true,
  parentName: true,
  studentName: true,
  relation: true,
  email: true,
  phone: true,
  leadType: true,
  focusArea: true,
  message: true,
  classBand: true,
  subjects: true,
  city: true,
  country: true,
  source: true,
  stage: true,
  priority: true,
  ebookDownloadedAt: true,
  nextFollowUpAt: true,
  archivedAt: true,
  createdAt: true,
  assignedCounselor: { select: { id: true, name: true } },
  demos: {
    orderBy: { scheduledAt: "desc" },
    take: 1,
    select: { status: true, scheduledAt: true },
  },
} satisfies Prisma.CounsellingRequestSelect;

export async function listLeads(f: LeadListFilters, viewerId: string) {
  const where = buildLeadWhere(f, viewerId);
  const [rows, total] = await prisma.$transaction([
    prisma.counsellingRequest.findMany({
      where,
      select: leadListSelect,
      orderBy: orderFor(f.sort),
      take: f.limit,
      skip: f.offset,
    }),
    prisma.counsellingRequest.count({ where }),
  ]);
  return { leads: rows, total };
}

/** Counts for the view tabs — one grouped query, not five. */
export async function leadViewCounts() {
  const [active, converted, lost, archived] = await prisma.$transaction([
    prisma.counsellingRequest.count({ where: { archivedAt: null, stage: { notIn: ["CONVERTED", "LOST"] } } }),
    prisma.counsellingRequest.count({ where: { stage: "CONVERTED" } }),
    prisma.counsellingRequest.count({ where: { archivedAt: null, stage: "LOST" } }),
    prisma.counsellingRequest.count({ where: { archivedAt: { not: null } } }),
  ]);
  return { active, converted, lost, archived };
}

export async function getLeadDetail(id: string) {
  const lead = await prisma.counsellingRequest.findUnique({
    where: { id },
    include: {
      assignedCounselor: { select: { id: true, name: true, email: true } },
      interestedPackage: { select: { id: true, name: true, priceMinor: true, currency: true, classCount: true } },
      selectedPackage: { select: { id: true, name: true, priceMinor: true, currency: true, classCount: true } },
      convertedStudent: {
        select: {
          id: true,
          user: { select: { name: true, email: true } },
          packages: {
            orderBy: { createdAt: "desc" },
            take: 5,
            select: {
              id: true,
              name: true,
              status: true,
              priceMinor: true,
              currency: true,
              classesPurchased: true,
              payments: { select: { status: true, amountMinor: true } },
            },
          },
        },
      },
      teacherLead: { select: { id: true, status: true } },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { author: { select: { name: true } } },
      },
      stageEvents: {
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { actor: { select: { name: true } } },
      },
      demos: {
        orderBy: { scheduledAt: "desc" },
        include: {
          mentor: { select: { id: true, user: { select: { name: true } } } },
          subject: { select: { id: true, name: true } },
          bookedBy: { select: { name: true } },
        },
      },
    },
  });
  return lead;
}

export type LeadDetail = NonNullable<Awaited<ReturnType<typeof getLeadDetail>>>;
