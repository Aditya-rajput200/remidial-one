import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { MentorApplicationStatus } from "@/lib/generated/prisma/enums";
import { classNumbers } from "@/lib/matching/classes";

/**
 * Teacher Management = the existing MentorProfile records, with workload,
 * class and feedback figures computed from real rows (never stored counts).
 * Every aggregate is a single grouped query over the page's ids — no N+1.
 */

export type TeacherFilters = {
  q?: string;
  status?: string;
  subjectId?: string;
  gradeId?: string;
  availability?: "declared" | "none";
  sort?: "name" | "students" | "completed" | "rating" | "newest";
  limit: number;
  offset: number;
};

const LISTED: MentorApplicationStatus[] = ["ACTIVE", "SUSPENDED", "REJECTED"];

export async function listTeachers(f: TeacherFilters) {
  const and: Prisma.MentorProfileWhereInput[] = [
    f.status ? { status: f.status as MentorApplicationStatus } : { status: { in: LISTED } },
  ];
  if (f.q) {
    and.push({
      OR: [
        { user: { name: { contains: f.q, mode: "insensitive" } } },
        { user: { email: { contains: f.q, mode: "insensitive" } } },
        { phone: { contains: f.q } },
        // Teacher Master ID (M001) or original Teacher Lead ID (T001).
        { teacherCode: { equals: f.q.toUpperCase() } },
        { lead: { leadCode: { equals: f.q.toUpperCase() } } },
      ],
    });
  }
  if (f.subjectId) and.push({ subjects: { some: { id: f.subjectId } } });
  if (f.gradeId) and.push({ grades: { some: { id: f.gradeId } } });
  if (f.availability === "declared") and.push({ availability: { some: {} } });
  if (f.availability === "none") and.push({ availability: { none: {} } });
  const where: Prisma.MentorProfileWhereInput = { AND: and };

  const orderBy: Prisma.MentorProfileOrderByWithRelationInput =
    f.sort === "newest" ? { createdAt: "desc" } : f.sort === "students" ? { requirements: { _count: "desc" } } : { user: { name: "asc" } };

  const [rows, total] = await prisma.$transaction([
    prisma.mentorProfile.findMany({
      where,
      select: {
        id: true,
        status: true,
        phone: true,
        highestQualification: true,
        degree: true,
        yearsExperience: true,
        maxStudents: true,
        createdAt: true,
        teacherCode: true,
        onboardedAt: true,
        lead: { select: { leadCode: true } },
        user: { select: { id: true, name: true, email: true, status: true } },
        subjects: { select: { id: true, name: true } },
        grades: { select: { id: true, name: true } },
        _count: {
          select: {
            availability: true,
            requirements: { where: { status: "ACTIVE" } },
          },
        },
      },
      orderBy,
      take: f.limit,
      skip: f.offset,
    }),
    prisma.mentorProfile.count({ where }),
  ]);

  const stats = await teacherStats(rows.map((r) => r.id));
  let teachers = rows.map((r) => ({ ...r, stats: stats.get(r.id)! }));
  // Rating / completed are computed, so those sorts happen on the page.
  if (f.sort === "completed") teachers = teachers.sort((a, b) => b.stats.completed - a.stats.completed);
  if (f.sort === "rating") teachers = teachers.sort((a, b) => (b.stats.averageRating ?? 0) - (a.stats.averageRating ?? 0));
  return { teachers, total };
}

export type TeacherStats = {
  upcoming: number;
  completed: number;
  cancelled: number;
  missed: number;
  averageRating: number | null;
  reviewCount: number;
  activeStudents: number;
};

export async function teacherStats(ids: string[]): Promise<Map<string, TeacherStats>> {
  const out = new Map<string, TeacherStats>(
    ids.map((id) => [id, { upcoming: 0, completed: 0, cancelled: 0, missed: 0, averageRating: null, reviewCount: 0, activeStudents: 0 }]),
  );
  if (ids.length === 0) return out;
  const now = new Date();
  const [byStatus, upcoming, ratings, students] = await Promise.all([
    prisma.booking.groupBy({
      by: ["mentorId", "status"],
      where: { mentorId: { in: ids }, status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW"] } },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["mentorId"],
      where: { mentorId: { in: ids }, status: { in: ["PENDING", "CONFIRMED"] }, scheduledAt: { gte: now } },
      _count: { _all: true },
    }),
    prisma.classFeedback.groupBy({
      by: ["mentorId"],
      where: { mentorId: { in: ids } },
      _avg: { overall: true },
      _count: { _all: true },
    }),
    // Distinct students with an active subject assignment.
    prisma.studentSubjectRequirement.groupBy({
      by: ["assignedMentorId", "studentId"],
      where: { assignedMentorId: { in: ids }, status: "ACTIVE" },
    }),
  ]);
  for (const row of byStatus) {
    const s = out.get(row.mentorId)!;
    if (row.status === "COMPLETED") s.completed = row._count._all;
    if (row.status === "CANCELLED") s.cancelled = row._count._all;
    if (row.status === "NO_SHOW") s.missed = row._count._all;
  }
  for (const row of upcoming) out.get(row.mentorId)!.upcoming = row._count._all;
  for (const row of ratings) {
    const s = out.get(row.mentorId)!;
    s.averageRating = row._avg.overall != null ? Math.round(row._avg.overall * 10) / 10 : null;
    s.reviewCount = row._count._all;
  }
  for (const row of students) if (row.assignedMentorId) out.get(row.assignedMentorId)!.activeStudents += 1;
  return out;
}

export async function getTeacherOverview(id: string) {
  const now = new Date();
  const mentor = await prisma.mentorProfile.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      isPublicProfile: true,
      bio: true,
      profileVideoUrl: true,
      phone: true,
      whatsapp: true,
      city: true,
      state: true,
      highestQualification: true,
      degree: true,
      institution: true,
      yearsExperience: true,
      qualifications: true,
      teachingStyle: true,
      languages: true,
      boards: true,
      employmentType: true,
      preferredMode: true,
      preferredDays: true,
      preferredHours: true,
      availabilityHoursPerWeek: true,
      maxStudents: true,
      maxClassesPerDay: true,
      timezone: true,
      onboardedAt: true,
      createdAt: true,
      teacherCode: true,
      expectedMonthlyEarnings: true,
      lead: { select: { id: true, leadCode: true, createdAt: true, source: true } },
      user: { select: { id: true, name: true, email: true, status: true, timezone: true, avatarUrl: true } },
      subjects: { select: { id: true, name: true } },
      grades: { select: { id: true, name: true, range: true } },
      availability: { select: { id: true, dayOfWeek: true, startHour: true, endHour: true }, orderBy: [{ dayOfWeek: "asc" }, { startHour: "asc" }] },
      unavailability: {
        where: { endsAt: { gte: now } },
        orderBy: { startsAt: "asc" },
        select: { id: true, startsAt: true, endsAt: true, reason: true },
      },
      requirements: {
        where: { status: { in: ["ACTIVE", "PAUSED"] } },
        select: {
          id: true,
          status: true,
          gradeLabel: true,
          assignedAt: true,
          preferredSlots: true,
          subject: { select: { name: true } },
          student: {
            select: {
              id: true,
              grade: true,
              user: { select: { name: true } },
              packages: {
                where: { status: { in: ["ACTIVE", "AWAITING_PAYMENT"] } },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { name: true, status: true },
              },
            },
          },
          bookings: {
            where: { status: { in: ["PENDING", "CONFIRMED"] }, scheduledAt: { gte: now } },
            orderBy: { scheduledAt: "asc" },
            take: 1,
            select: { scheduledAt: true },
          },
          _count: { select: { bookings: { where: { status: "COMPLETED" } } } },
        },
        orderBy: { assignedAt: "desc" },
      },
    },
  });
  if (!mentor) return null;

  const [stats, attendance, reviews, demos] = await Promise.all([
    teacherStats([id]).then((m) => m.get(id)!),
    prisma.classReport.groupBy({
      by: ["attendance"],
      where: { booking: { mentorId: id } },
      _count: { _all: true },
    }),
    prisma.classFeedback.findMany({
      where: { mentorId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        teachingQuality: true,
        clarity: true,
        punctuality: true,
        overall: true,
        review: true,
        createdAt: true,
        student: { select: { user: { select: { name: true } } } },
        booking: { select: { scheduledAt: true, subject: { select: { name: true } } } },
      },
    }),
    prisma.demoClass.groupBy({ by: ["status"], where: { mentorId: id }, _count: { _all: true } }),
  ]);
  const averages = await prisma.classFeedback.aggregate({
    where: { mentorId: id },
    _avg: { teachingQuality: true, clarity: true, punctuality: true, overall: true },
  });

  const totalHeld = stats.completed + stats.missed;
  return {
    mentor,
    performance: {
      ...stats,
      totalConducted: totalHeld,
      completionRate: totalHeld + stats.cancelled > 0 ? Math.round((stats.completed / (totalHeld + stats.cancelled)) * 100) : null,
      attendance: Object.fromEntries(attendance.map((a) => [a.attendance, a._count._all])),
      demos: Object.fromEntries(demos.map((d) => [d.status, d._count._all])),
      averages: averages._avg,
    },
    reviews,
  };
}

// ---------------------------------------------------------------------------
// Capacity vs demand (brief §11.3) — computed from live records only.
// ---------------------------------------------------------------------------

export async function capacityReport() {
  const [grades, subjects, teachers, requirements, leads] = await Promise.all([
    prisma.grade.findMany({ select: { id: true, name: true, range: true }, orderBy: { name: "asc" } }),
    prisma.subject.findMany({ where: { isPublished: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.mentorProfile.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        maxStudents: true,
        subjects: { select: { id: true } },
        grades: { select: { id: true } },
        _count: { select: { requirements: { where: { status: "ACTIVE" } } } },
      },
    }),
    prisma.studentSubjectRequirement.findMany({
      where: { status: "ACTIVE" },
      select: { subjectId: true, gradeLabel: true, assignedMentorId: true, student: { select: { grade: true } } },
    }),
    prisma.counsellingRequest.findMany({
      where: { archivedAt: null, stage: { notIn: ["CONVERTED", "LOST"] } },
      select: { subjects: true, classBand: true },
    }),
  ]);

  const subjectByName = new Map(subjects.map((s) => [s.name.toLowerCase(), s.id]));
  const gradeFor = (label: string | null | undefined): string | null => {
    const nums = classNumbers(label);
    if (nums.length === 0) return null;
    const g = grades.find((gr) => classNumbers(gr.range).some((n) => nums.includes(n)));
    return g?.id ?? null;
  };

  type Cell = {
    gradeId: string;
    subjectId: string;
    teachers: number;
    teachersWithRoom: number;
    activeStudents: number;
    unassigned: number;
    openLeads: number;
  };
  const cells = new Map<string, Cell>();
  const cell = (gradeId: string, subjectId: string) => {
    const k = `${gradeId}:${subjectId}`;
    let c = cells.get(k);
    if (!c) {
      c = { gradeId, subjectId, teachers: 0, teachersWithRoom: 0, activeStudents: 0, unassigned: 0, openLeads: 0 };
      cells.set(k, c);
    }
    return c;
  };

  for (const t of teachers) {
    const room = t.maxStudents == null || t._count.requirements < t.maxStudents;
    for (const g of t.grades) {
      for (const s of t.subjects) {
        const c = cell(g.id, s.id);
        c.teachers += 1;
        if (room) c.teachersWithRoom += 1;
      }
    }
  }
  let unplacedRequirements = 0;
  for (const r of requirements) {
    const g = gradeFor(r.gradeLabel ?? r.student.grade);
    if (!g) {
      unplacedRequirements += 1;
      continue;
    }
    const c = cell(g, r.subjectId);
    c.activeStudents += 1;
    if (!r.assignedMentorId) c.unassigned += 1;
  }
  for (const l of leads) {
    const g = gradeFor(l.classBand);
    if (!g) continue;
    for (const name of l.subjects) {
      const sid = subjectByName.get(name.toLowerCase());
      if (sid) cell(g, sid).openLeads += 1;
    }
  }

  const rows = [...cells.values()].map((c) => {
    const demand = c.activeStudents + c.openLeads;
    // Demand per teacher with room. No teacher but real demand = critical.
    const ratio = c.teachersWithRoom === 0 ? (demand > 0 ? Infinity : 0) : demand / c.teachersWithRoom;
    const level =
      demand === 0 ? "NONE" : ratio === Infinity ? "CRITICAL" : ratio >= 4 ? "HIGH" : ratio >= 2 ? "MEDIUM" : "LOW";
    return {
      ...c,
      grade: grades.find((g) => g.id === c.gradeId)!.name,
      subject: subjects.find((s) => s.id === c.subjectId)?.name ?? "Unknown subject",
      demand,
      demandLevel: level as "NONE" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
      excessCapacity: demand === 0 && c.teachersWithRoom > 0,
    };
  });
  const order = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, NONE: 4 };
  rows.sort((a, b) => order[a.demandLevel] - order[b.demandLevel] || b.demand - a.demand);

  const workload = teachers.map((t) => ({ id: t.id, students: t._count.requirements, max: t.maxStudents }));
  return {
    rows,
    unplacedRequirements,
    overloaded: workload.filter((w) => w.max != null && w.students > w.max).length,
    idle: workload.filter((w) => w.students === 0).length,
    activeTeachers: teachers.length,
  };
}
