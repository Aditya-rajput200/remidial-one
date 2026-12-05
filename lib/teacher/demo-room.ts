import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { appUrl } from "@/lib/email/app-url";
import { sendEmail } from "@/lib/email/send";
import { teacherDemoScheduledEmail } from "@/lib/email/templates";
import { checkRateLimit } from "@/lib/security/rate-limit";

/**
 * Teacher demo classes run in our own LiveKit classroom, not Google Meet.
 *
 * During onboarding the applicant has no usable login (shell MENTOR user — see
 * lib/teacher/application-token.ts), so their way in is a signed link:
 *   /demo-room/<demoId>.<hmac>
 * The HMAC is derived from LIVEKIT_API_SECRET with a purpose prefix, so
 * nothing is stored and no migration is needed — the link is recomputable for
 * "Copy link" / "Resend invite". The link alone grants nothing outside the
 * demo's join window; staff join separately through their own session at
 * /demo-room/host/<mentorProfileId>/<demoId>.
 */

const PURPOSE = "teacher-demo-join:v1:";
const DEFAULT_DURATION_MIN = 45;
/** Applicant may enter this early (matches lib/classes/joinWindow.ts). */
const TEACHER_OPENS_MIN_BEFORE = 15;
/** Staff can open the room earlier to set up / test. */
const HOST_OPENS_MIN_BEFORE = 60;
/** The room stays open this long past the scheduled end. */
const CLOSES_MIN_AFTER = 60;

function secret(): string {
  const s = process.env.TEACHER_DEMO_LINK_SECRET || process.env.LIVEKIT_API_SECRET;
  if (!s) throw new Error("LIVEKIT_API_SECRET is not set. See .env.example.");
  return s;
}

function sign(demoId: string): string {
  return createHmac("sha256", secret()).update(PURPOSE + demoId).digest("base64url").slice(0, 32);
}

export function demoJoinToken(demoId: string): string {
  return `${demoId}.${sign(demoId)}`;
}

export function demoJoinUrl(demoId: string): string {
  return appUrl(`/demo-room/${demoJoinToken(demoId)}`);
}

export function demoHostPath(mentorProfileId: string, demoId: string): string {
  return `/demo-room/host/${mentorProfileId}/${demoId}`;
}

/** Returns the demoId for a valid token, else null. Constant-time compare. */
export function verifyDemoJoinToken(token: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const demoId = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  let expected: Buffer;
  try {
    expected = Buffer.from(sign(demoId));
  } catch {
    return null;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return demoId;
}

export function demoRoomName(demoId: string): string {
  return `teacher-demo-${demoId}`;
}

export function demoWindow(
  demo: { scheduledAt: Date; durationMinutes: number | null },
  who: "teacher" | "host",
) {
  const start = demo.scheduledAt.getTime();
  const duration = demo.durationMinutes ?? DEFAULT_DURATION_MIN;
  const before = who === "host" ? HOST_OPENS_MIN_BEFORE : TEACHER_OPENS_MIN_BEFORE;
  return {
    opensAt: new Date(start - before * 60_000),
    endsAt: new Date(start + duration * 60_000),
    closesAt: new Date(start + (duration + CLOSES_MIN_AFTER) * 60_000),
  };
}

export type DemoJoinDecision =
  | { ok: true; ttlSeconds: number; closesAt: Date }
  | { ok: false; status: number; code: "NOT_OPEN" | "CLOSED" | "CLOSED_APPLICATION"; error: string; opensAt?: Date };

export function decideDemoJoin(
  demo: { scheduledAt: Date; durationMinutes: number | null },
  who: "teacher" | "host",
  now = new Date(),
): DemoJoinDecision {
  const { opensAt, closesAt } = demoWindow(demo, who);
  if (now < opensAt) {
    return {
      ok: false,
      status: 403,
      code: "NOT_OPEN",
      opensAt,
      error: `The demo room opens at ${opensAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST.`,
    };
  }
  if (now > closesAt) {
    return { ok: false, status: 410, code: "CLOSED", error: "This demo class has ended. Ask the team to schedule a new one if needed." };
  }
  return { ok: true, closesAt, ttlSeconds: Math.floor((closesAt.getTime() - now.getTime()) / 1000) };
}

export const demoRoomSelect = {
  id: true,
  scheduledAt: true,
  durationMinutes: true,
  subject: true,
  gradeLabel: true,
  topic: true,
  notes: true,
  result: true,
  ratings: true,
  evaluatorComments: true,
  mentorProfileId: true,
  evaluator: { select: { name: true } },
  mentorProfile: {
    select: { id: true, status: true, user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
  },
} as const;

export function loadDemoForRoom(demoId: string) {
  return prisma.teacherDemo.findUnique({ where: { id: demoId }, select: demoRoomSelect });
}

/** IST, regardless of the server's own timezone (Vercel runs in UTC). */
export function formatDemoWhen(d: Date): string {
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

/** Emails the applicant their personal classroom link. Used on schedule and "Resend invite". */
export async function sendDemoInvite(demoId: string, opts: { reminder?: boolean; rescheduled?: boolean } = {}) {
  const demo = await loadDemoForRoom(demoId);
  if (!demo) throw new Error("Demo not found");
  const mail = teacherDemoScheduledEmail({
    name: demo.mentorProfile.user.name,
    when: formatDemoWhen(demo.scheduledAt),
    joinUrl: demoJoinUrl(demo.id),
    subject: demo.subject,
    gradeLabel: demo.gradeLabel,
    topic: demo.topic,
    durationMinutes: demo.durationMinutes,
    reminder: opts.reminder,
    rescheduled: opts.rescheduled,
  });
  await sendEmail({ to: demo.mentorProfile.user.email, subject: mail.subject, html: mail.html });
  return demo;
}

/**
 * Resolves the applicant's signed link (/demo-room/<token>) for the public
 * API routes under app/api/demo-room/[token]. Rate-limited per IP; rejected
 * applicants' links stop working.
 */
export async function resolveApplicantDemo(request: Request, token: string) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`demo-room:${ip}`, 120, 10 * 60_000)) return { limited: true as const, demo: null };
  const demoId = verifyDemoJoinToken(decodeURIComponent(token));
  if (!demoId) return { limited: false as const, demo: null };
  const demo = await loadDemoForRoom(demoId);
  if (!demo || demo.mentorProfile.status === "REJECTED") return { limited: false as const, demo: null };
  return { limited: false as const, demo };
}
