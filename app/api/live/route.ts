import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser, getEffectivePermissions } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import type { PermissionKey } from "@/lib/auth/permissions";

/**
 * Live-update heartbeat for the dashboards (components/dashboard/LiveUpdates).
 *
 * Returns a small "change token" per data area the caller can see: row count
 * + newest updatedAt. The browser polls this every ~15s while the tab is
 * visible; when any token changes, it refetches whatever is on screen. So a
 * new lead, a rescheduled class or a new message shows up without a reload,
 * and an idle dashboard costs one tiny request per poll.
 *
 * Tokens reveal only "something changed", never the data itself, and each
 * staff scope is gated by the same permission its list page needs.
 */

export const dynamic = "force-dynamic";

type Agg = { _count: number; _max: { updatedAt?: Date | null; createdAt?: Date | null; lastMessageAt?: Date | null } };

function token(agg: Agg): string {
  const max = agg._max.updatedAt ?? agg._max.lastMessageAt ?? agg._max.createdAt ?? null;
  return `${agg._count}:${max ? max.getTime() : 0}`;
}

// Staff scopes are global (not per user), so one computation is shared by
// every admin polling within this window on the same server instance.
const GLOBAL_TTL_MS = 4_000;
const globalCache = new Map<string, { at: number; value: Promise<string> }>();

function cachedGlobal(scope: string, compute: () => Promise<string>): Promise<string> {
  const hit = globalCache.get(scope);
  if (hit && Date.now() - hit.at < GLOBAL_TTL_MS) return hit.value;
  const value = compute().catch((error) => {
    globalCache.delete(scope);
    throw error;
  });
  globalCache.set(scope, { at: Date.now(), value });
  return value;
}

const STAFF_SCOPES: { scope: string; permissions: PermissionKey[]; compute: () => Promise<string> }[] = [
  {
    scope: "leads",
    permissions: ["leads.read", "support.read"],
    compute: async () => token(await prisma.counsellingRequest.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "demos",
    permissions: ["leads.read", "demos.manage"],
    compute: async () => token(await prisma.demoClass.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "teacherLeads",
    permissions: ["teacher_leads.read"],
    compute: async () => token(await prisma.teacherLead.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "inquiries",
    permissions: ["support.read"],
    compute: async () => token(await prisma.contactMessage.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "queries",
    permissions: ["support.read"],
    compute: async () => token(await prisma.studentQuery.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "teachers",
    permissions: ["mentors.read", "teacher_onboarding.read"],
    compute: async () => token(await prisma.mentorProfile.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "students",
    permissions: ["students.read"],
    compute: async () => token(await prisma.studentProfile.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "bookings",
    permissions: ["bookings.read", "classes.schedule"],
    compute: async () => token(await prisma.booking.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
  {
    scope: "payments",
    permissions: ["payments.read"],
    compute: async () => token(await prisma.payment.aggregate({ _count: true, _max: { updatedAt: true } })),
  },
];

async function ownScopes(user: { id: string; role: string }): Promise<Record<string, string>> {
  const out: Record<string, string> = {};

  // Classes / homework / messages for one or more student profiles.
  const forStudents = async (studentIds: string[]) => {
    if (studentIds.length === 0) return;
    const [bookings, homework, threads] = await Promise.all([
      prisma.booking.aggregate({ where: { studentId: { in: studentIds } }, _count: true, _max: { updatedAt: true } }),
      prisma.homework.aggregate({ where: { booking: { studentId: { in: studentIds } } }, _count: true, _max: { updatedAt: true } }),
      prisma.messageThread.aggregate({ where: { studentId: { in: studentIds } }, _count: true, _max: { lastMessageAt: true } }),
    ]);
    out.classes = token(bookings);
    out.homework = token(homework);
    out.messages = token(threads);
  };

  if (user.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (profile) await forStudents([profile.id]);
  } else if (user.role === "PARENT") {
    const links = await prisma.parentChildLink.findMany({
      where: { parent: { userId: user.id }, status: "APPROVED" },
      select: { studentId: true },
    });
    await forStudents(links.map((l) => l.studentId));
  } else if (user.role === "MENTOR") {
    const profile = await prisma.mentorProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (profile) {
      const [bookings, homework, threads, demos] = await Promise.all([
        prisma.booking.aggregate({ where: { mentorId: profile.id }, _count: true, _max: { updatedAt: true } }),
        prisma.homework.aggregate({ where: { booking: { mentorId: profile.id } }, _count: true, _max: { updatedAt: true } }),
        prisma.messageThread.aggregate({ where: { mentorId: profile.id }, _count: true, _max: { lastMessageAt: true } }),
        prisma.demoClass.aggregate({ where: { mentorId: profile.id }, _count: true, _max: { updatedAt: true } }),
      ]);
      out.classes = token(bookings);
      out.homework = token(homework);
      out.messages = token(threads);
      out.demos = token(demos);
    }
  } else if (user.role === "WRITER") {
    // The /write studio refreshes when an editor publishes or sends a draft back.
    out.writerPosts = token(
      await prisma.blogPost.aggregate({ where: { authorId: user.id }, _count: true, _max: { updatedAt: true } }),
    );
  }
  return out;
}

export async function GET() {
  try {
    const user = await requireUser();

    const notificationsP = Promise.all([
      prisma.notification.aggregate({ where: { userId: user.id }, _count: true, _max: { createdAt: true } }),
      prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]).then(([agg, unread]) => `${token(agg)}:${unread}`);

    const isStaff = !["STUDENT", "PARENT", "MENTOR", "WRITER"].includes(user.role);
    const staffP = isStaff
      ? getEffectivePermissions(user.id, user.role).then(async (perms) => {
          const visible = STAFF_SCOPES.filter((s) => s.permissions.some((p) => perms.has(p)));
          const values = await Promise.all(visible.map((s) => cachedGlobal(s.scope, s.compute)));
          return Object.fromEntries(visible.map((s, i) => [s.scope, values[i]]));
        })
      : Promise.resolve({});

    const [notifications, staff, own] = await Promise.all([
      notificationsP,
      staffP,
      isStaff ? Promise.resolve({}) : ownScopes(user),
    ]);

    return NextResponse.json(
      { scopes: { notifications, ...staff, ...own } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
