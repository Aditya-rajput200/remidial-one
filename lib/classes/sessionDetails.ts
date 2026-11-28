/**
 * Turns a class's SessionAttendance rows (one per join; leftAt null while still
 * connected) into what an admin wants to know about it: who was there, for how
 * many minutes, how late, and how long teacher and student were actually in
 * the room together.
 *
 * Pure so it can be unit-tested. An open row (still connected, or a browser
 * that closed without sending "leave") is counted up to `until` — the earlier
 * of now and the room's close — so a dropped tab can't inflate minutes forever.
 */

export type AttendanceRow = {
  userId: string;
  userName: string;
  joinedAt: Date;
  leftAt: Date | null;
};

export type ParticipantRole = "student" | "teacher" | "moderator";

export type ParticipantSummary = {
  userId: string;
  name: string;
  role: ParticipantRole;
  joins: number;
  firstJoinAt: string;
  lastLeftAt: string | null;
  connectedMinutes: number;
  stillConnected: boolean;
  /** Minutes after the scheduled start of the first join; 0 if on time or early. */
  lateByMinutes: number;
};

export type SessionSummary = {
  participantCount: number;
  participants: ParticipantSummary[];
  studentPresent: boolean;
  teacherPresent: boolean;
  /** Minutes the student and teacher were connected at the same time. */
  togetherMinutes: number;
  /** First join to last leave across everyone, or null if nobody joined. */
  roomOpenMinutes: number | null;
  scheduledMinutes: number;
};

type Interval = { start: number; end: number };

function merge(intervals: Interval[]): Interval[] {
  const sorted = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

function totalMs(intervals: Interval[]) {
  return intervals.reduce((sum, i) => sum + (i.end - i.start), 0);
}

function intersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i].start, b[j].start);
    const end = Math.min(a[i].end, b[j].end);
    if (end > start) out.push({ start, end });
    if (a[i].end < b[j].end) i += 1;
    else j += 1;
  }
  return out;
}

const toMinutes = (ms: number) => Math.round(ms / 60_000);

export function summarizeAttendance(
  rows: AttendanceRow[],
  context: {
    scheduledAt: Date;
    durationMinutes: number;
    studentUserId: string;
    mentorUserId: string;
    /** Open rows are counted up to here. */
    until: Date;
  },
): SessionSummary {
  const untilMs = context.until.getTime();
  const byUser = new Map<string, AttendanceRow[]>();
  for (const row of rows) {
    const list = byUser.get(row.userId);
    if (list) list.push(row);
    else byUser.set(row.userId, [row]);
  }

  const intervalsByUser = new Map<string, Interval[]>();
  const participants: ParticipantSummary[] = [...byUser.entries()].map(([userId, list]) => {
    const sorted = [...list].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
    const intervals = merge(
      sorted.map((row) => ({
        start: row.joinedAt.getTime(),
        end: Math.min(row.leftAt ? row.leftAt.getTime() : untilMs, untilMs),
      })),
    );
    intervalsByUser.set(userId, intervals);

    const leaves = sorted.map((row) => row.leftAt).filter((value): value is Date => value !== null);
    const role: ParticipantRole =
      userId === context.studentUserId ? "student" : userId === context.mentorUserId ? "teacher" : "moderator";
    const lateMs = sorted[0].joinedAt.getTime() - context.scheduledAt.getTime();

    return {
      userId,
      name: sorted[0].userName,
      role,
      joins: sorted.length,
      firstJoinAt: sorted[0].joinedAt.toISOString(),
      lastLeftAt: leaves.length > 0 ? new Date(Math.max(...leaves.map((d) => d.getTime()))).toISOString() : null,
      connectedMinutes: toMinutes(totalMs(intervals)),
      stillConnected: sorted.some((row) => row.leftAt === null) && untilMs > Date.now() - 1000,
      lateByMinutes: role === "moderator" ? 0 : Math.max(0, toMinutes(lateMs)),
    };
  });

  const order: Record<ParticipantRole, number> = { teacher: 0, student: 1, moderator: 2 };
  participants.sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));

  const studentIntervals = intervalsByUser.get(context.studentUserId) ?? [];
  const teacherIntervals = intervalsByUser.get(context.mentorUserId) ?? [];
  const everyone = merge([...intervalsByUser.values()].flat());

  return {
    participantCount: participants.length,
    participants,
    studentPresent: studentIntervals.length > 0,
    teacherPresent: teacherIntervals.length > 0,
    togetherMinutes: toMinutes(totalMs(intersect(studentIntervals, teacherIntervals))),
    roomOpenMinutes:
      everyone.length > 0 ? toMinutes(everyone[everyone.length - 1].end - everyone[0].start) : null,
    scheduledMinutes: context.durationMinutes,
  };
}
