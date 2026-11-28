"use client";

import { useMemo, useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ClassDetailPanel } from "@/components/admin/ClassDetailPanel";
import { zonedParts } from "@/lib/time/platform";
import { cn } from "@/lib/cn";

export type CalendarClassDto = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  gradeLabel: string | null;
  cancelReason: string | null;
  rescheduleReason: string | null;
  attended: boolean;
  noteCount: number;
  startedAt: string | null;
  endedAt: string | null;
  mentorRating: number | null;
  subject: { id: string; name: string };
  studentId: string;
  studentName: string;
  mentorId: string;
  mentorName: string;
  scheduledByName: string | null;
  requirementId: string | null;
  packageId: string | null;
  packageName: string | null;
  packageStatus: string;
  seriesId: string | null;
  plannedTopic: string | null;
  reportFiled: boolean;
  reportedAttendance: "PRESENT" | "LATE" | "ABSENT" | null;
  homeworkCount: number;
};

type Options = {
  subjects: { id: string; name: string }[];
  mentors: { id: string; name: string }[];
};

type StudentOption = { id: string; user: { name: string } };

type View = "day" | "week" | "month";

const STATUS_DOT: Record<string, string> = {
  CONFIRMED: "bg-lime",
  PENDING: "bg-muted-2",
  COMPLETED: "bg-ink",
  CANCELLED: "bg-error",
  NO_SHOW: "bg-error",
  RESCHEDULED: "bg-muted-2",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Civil-date helpers. These carry a year/month/day only — the UTC instant is
 * incidental (noon, to stay clear of DST edges) and is never treated as a real
 * time. Real instants always come from the API as ISO strings and are grouped
 * by their *zoned* day key, so a class at 00:30 IST lands on the right cell
 * whatever zone the browser is in.
 */
function civil(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day, 12));
}
function civilKey(date: Date) {
  return `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
}
function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}
/** The civil-day key an instant falls on, read in `timezone`. */
function zonedKey(iso: string, timezone: string) {
  const parts = zonedParts(new Date(iso), timezone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function ClassCalendar({
  canSchedule,
  canModerate,
  timezone,
  initialStudentId,
}: {
  canSchedule: boolean;
  /** Holds meetings.join_any — may enter a class visibly or invisibly. */
  canModerate: boolean;
  timezone: string;
  /** Deep-link filter, e.g. from a student record ("see on the calendar"). */
  initialStudentId?: string;
}) {
  const [view, setView] = useState<View>("week");
  // Anchor is a civil date, not an instant — "the day the user is looking at".
  const [anchor, setAnchor] = useState(() => {
    const now = zonedParts(new Date(), timezone);
    return civil(now.year, now.month, now.day);
  });
  const [studentId, setStudentId] = useState(initialStudentId ?? "");
  const [mentorId, setMentorId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: options } = useApi<Options>("/api/counsellor/options");
  const { data: studentData } = useApi<{ students: StudentOption[] }>(
    "/api/counsellor/students?scope=all&limit=200",
  );

  const cells = useMemo(() => {
    if (view === "day") return [anchor];
    if (view === "week") {
      const start = addDays(anchor, -anchor.getUTCDay());
      return Array.from({ length: 7 }, (_, index) => addDays(start, index));
    }
    const firstOfMonth = civil(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1);
    const gridStart = addDays(firstOfMonth, -firstOfMonth.getUTCDay());
    return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  }, [view, anchor]);

  // Over-fetch by a day either side rather than converting a civil date to a
  // UTC instant in an arbitrary zone: grouping is done by zoned key anyway, so
  // the extra rows simply fall outside every cell.
  const rangeFrom = addDays(cells[0], -1);
  const rangeTo = addDays(cells[cells.length - 1], 2);

  const params = new URLSearchParams({ from: rangeFrom.toISOString(), to: rangeTo.toISOString() });
  if (studentId) params.set("studentId", studentId);
  if (mentorId) params.set("mentorId", mentorId);
  if (subjectId) params.set("subjectId", subjectId);
  if (status) params.set("status", status);

  const { data, error } = useApi<{ classes: CalendarClassDto[]; timezone: string; timezoneLabel: string }>(
    `/api/calendar?${params.toString()}`,
    { keepPreviousData: true },
  );

  const tz = data?.timezone ?? timezone;
  const classes = data?.classes;

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarClassDto[]>();
    for (const klass of classes ?? []) {
      const key = zonedKey(klass.scheduledAt, tz);
      const list = map.get(key);
      if (list) list.push(klass);
      else map.set(key, [klass]);
    }
    return map;
  }, [classes, tz]);

  const selected = (classes ?? []).find((klass) => klass.id === selectedId) ?? null;

  function shift(direction: -1 | 1) {
    setSelectedId(null);
    if (view === "day") setAnchor((prev) => addDays(prev, direction));
    else if (view === "week") setAnchor((prev) => addDays(prev, direction * 7));
    else
      setAnchor((prev) => civil(prev.getUTCFullYear(), prev.getUTCMonth() + 1 + direction, 1));
  }

  const todayKey = (() => {
    const now = zonedParts(new Date(), tz);
    return `${now.year}-${now.month}-${now.day}`;
  })();

  const heading = (() => {
    if (view === "day")
      return anchor.toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (view === "month")
      return anchor.toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });
    const start = cells[0];
    const end = cells[cells.length - 1];
    return `${start.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })} — ${end.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })}`;
  })();

  return (
    <div className="flex flex-col gap-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-full border border-border bg-white p-1">
          {(["day", "week", "month"] as View[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setView(option);
                setSelectedId(null);
              }}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-colors duration-150",
                view === option ? "bg-ink text-white" : "text-muted hover:text-ink",
              )}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="Previous"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-muted hover:border-ink/40 hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="Next"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-muted hover:border-ink/40 hover:text-ink"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const now = zonedParts(new Date(), tz);
              setAnchor(civil(now.year, now.month, now.day));
              setSelectedId(null);
            }}
          >
            Today
          </Button>
        </div>

        <p className="text-sm font-semibold text-ink">{heading}</p>
        {data?.timezoneLabel ? <Badge tone="outline">{data.timezoneLabel}</Badge> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select aria-label="Filter by student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="">All students</option>
          {(studentData?.students ?? []).map((student) => (
            <option key={student.id} value={student.id}>
              {student.user.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Filter by teacher" value={mentorId} onChange={(e) => setMentorId(e.target.value)}>
          <option value="">All teachers</option>
          {(options?.mentors ?? []).map((mentor) => (
            <option key={mentor.id} value={mentor.id}>
              {mentor.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Filter by subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">All subjects</option>
          {(options?.subjects ?? []).map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Active + past (no superseded)</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PENDING">Pending</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="NO_SHOW">No show</option>
          <option value="RESCHEDULED">Superseded (moved)</option>
        </Select>
      </div>

      {error ? (
        <p role="alert" className="text-sm font-medium text-error">
          {error}
        </p>
      ) : null}

      <div className={cn("grid gap-5", selected ? "lg:grid-cols-[1fr_360px]" : "grid-cols-1")}>
        <div>
          {classes === undefined ? (
            <Skeleton className="h-96 w-full rounded-2xl" />
          ) : view === "month" ? (
            <div className="overflow-hidden rounded-2xl border border-border bg-white">
              <div className="grid grid-cols-7 border-b border-border">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="px-2 py-2 text-center text-xs uppercase tracking-wide text-muted-2">
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((cell) => {
                  const dayClasses = byDay.get(civilKey(cell)) ?? [];
                  const inMonth = cell.getUTCMonth() === anchor.getUTCMonth();
                  return (
                    <div
                      key={cell.toISOString()}
                      className={cn(
                        "min-h-[96px] border-b border-r border-border p-1.5 last:border-r-0",
                        !inMonth && "bg-surface/60",
                        civilKey(cell) === todayKey && "bg-lime-soft/40",
                      )}
                    >
                      <div className={cn("px-1 text-xs", inMonth ? "text-muted" : "text-muted-2")}>
                        {cell.getUTCDate()}
                      </div>
                      <div className="flex flex-col gap-1">
                        {dayClasses.slice(0, 3).map((klass) => (
                          <ClassChip
                            key={klass.id}
                            klass={klass}
                            timezone={tz}
                            onSelect={() => setSelectedId(klass.id)}
                            compact
                          />
                        ))}
                        {dayClasses.length > 3 ? (
                          <span className="px-1 text-[11px] text-muted-2">+{dayClasses.length - 3} more</span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={cn("grid gap-3", view === "week" ? "md:grid-cols-7" : "grid-cols-1")}>
              {cells.map((cell) => {
                const dayClasses = byDay.get(civilKey(cell)) ?? [];
                return (
                  <div
                    key={cell.toISOString()}
                    className={cn(
                      "flex flex-col gap-2 rounded-2xl border border-border bg-white p-3",
                      civilKey(cell) === todayKey && "border-lime",
                    )}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                        {WEEKDAYS[cell.getUTCDay()]} {cell.getUTCDate()}
                      </span>
                      {dayClasses.length > 0 ? (
                        <span className="text-[11px] text-muted-2">{dayClasses.length}</span>
                      ) : null}
                    </div>
                    {dayClasses.length === 0 ? (
                      <p className="py-2 text-xs text-muted-2">No classes</p>
                    ) : (
                      dayClasses.map((klass) => (
                        <ClassChip
                          key={klass.id}
                          klass={klass}
                          timezone={tz}
                          onSelect={() => setSelectedId(klass.id)}
                        />
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {classes !== undefined && classes.length === 0 ? (
            <div className="pt-5">
              <EmptyState
                icon={CalendarClock}
                title="No classes in this range"
                description={
                  studentId || mentorId || subjectId || status
                    ? "Try clearing the filters, or move to another week."
                    : "Schedule a class from a student's record, or with the form above."
                }
              />
            </div>
          ) : null}
        </div>

        {selected ? (
          <ClassDetailPanel
            klass={selected}
            timezone={tz}
            canSchedule={canSchedule}
            canModerate={canModerate}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </div>
    </div>
  );
}

function ClassChip({
  klass,
  timezone,
  onSelect,
  compact,
}: {
  klass: CalendarClassDto;
  timezone: string;
  onSelect: () => void;
  compact?: boolean;
}) {
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(klass.scheduledAt));

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full flex-col gap-0.5 rounded-lg border border-border bg-white px-2 py-1.5 text-left transition-colors duration-150 hover:border-ink/40",
        klass.status === "CANCELLED" && "opacity-60",
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT[klass.status] ?? "bg-muted-2")} aria-hidden />
        <span className="text-[11px] font-semibold text-ink">{time}</span>
        {!compact ? <span className="text-[11px] text-muted-2">{klass.durationMinutes}m</span> : null}
      </span>
      <span className="truncate text-[11px] font-medium text-ink">{klass.subject.name}</span>
      {!compact ? (
        <span className="truncate text-[11px] text-muted">
          {klass.studentName} · {klass.mentorName}
        </span>
      ) : null}
    </button>
  );
}
