"use client";

import { useMemo, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import {
  ALL_DAYS,
  MAX_SERIES_LENGTH,
  SCHEDULE_PERIODS,
  SCHEDULE_PERIOD_LABELS,
  buildSeriesDates,
  type SchedulePeriod,
} from "@/lib/classes/recurrence";
import { formatClassTime } from "@/lib/time/platform";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { toast, toastError } from "@/lib/toast";

type StudentOption = {
  id: string;
  user: { name: string; email: string };
  requirements: {
    id: string;
    subject: { name: string };
    assignedMentor: { id: string; user: { name: string } } | null;
  }[];
};

const DURATIONS = [30, 45, 60, 75, 90, 120];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Schedules one class or a whole timetable: the same time on every selected
 * weekday, for 1/2/3 days, 1/2 weeks or 1/2 months. The teacher isn't chosen
 * here — it comes from the subject enrollment, so a class can never be booked
 * with someone who isn't the assigned teacher.
 *
 * The preview below the form is built with the same function the server uses
 * (lib/classes/recurrence.ts), so the count shown is the count created.
 *
 * `datetime-local` gives a wall-clock value with no zone, which the browser
 * resolves in the viewer's zone. For a single-timezone business that's the
 * right default (the counsellor types the time they mean).
 */
export function ScheduleClassForm({
  studentId,
  preselectRequirementId,
  timezone = "Asia/Kolkata",
  onScheduled,
}: {
  /** Locks the form to one student (used on the student detail page). */
  studentId?: string;
  /** Opens the form on one subject — e.g. from a requirement's "Schedule classes" button. */
  preselectRequirementId?: string;
  /** The platform timezone, for the preview. The server is the source of truth. */
  timezone?: string;
  onScheduled?: () => void;
}) {
  const { data } = useApi<{ students: StudentOption[] }>("/api/counsellor/students?scope=all&limit=200");

  const [selectedStudentId, setSelectedStudentId] = useState(studentId ?? "");
  const [requirementId, setRequirementId] = useState(preselectRequirementId ?? "");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [period, setPeriod] = useState<SchedulePeriod>("1D");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([...ALL_DAYS]);
  const [plannedTopic, setPlannedTopic] = useState("");
  const [note, setNote] = useState("");

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ count: number; warnings: string[] } | null>(null);

  const students = useMemo(() => data?.students ?? [], [data]);
  const student = useMemo(
    () => students.find((candidate) => candidate.id === (studentId ?? selectedStudentId)),
    [students, studentId, selectedStudentId],
  );

  const schedulable = (student?.requirements ?? []).filter((requirement) => requirement.assignedMentor);
  const unassigned = (student?.requirements ?? []).filter((requirement) => !requirement.assignedMentor);

  const preview = useMemo(() => {
    if (!scheduledAt) return null;
    const start = new Date(scheduledAt);
    if (Number.isNaN(start.getTime())) return null;
    return buildSeriesDates({ start, period, daysOfWeek, timeZone: timezone });
  }, [scheduledAt, period, daysOfWeek, timezone]);

  const isSeries = period !== "1D";
  const count = preview?.length ?? 0;
  const tooMany = count > MAX_SERIES_LENGTH;

  function toggleDay(day: number) {
    setDaysOfWeek((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  }

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetchJson<{ classes: { id: string }[]; warnings: string[] }>("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requirementId,
          scheduledAt: new Date(scheduledAt).toISOString(),
          durationMinutes,
          period,
          // A single class ignores the weekday filter, so don't let an
          // unticked day silently produce zero classes.
          daysOfWeek: isSeries ? daysOfWeek : [...ALL_DAYS],
          plannedTopic: plannedTopic.trim() || undefined,
          note: note.trim() || undefined,
        }),
      });
      setResult({ count: response.classes.length, warnings: response.warnings });
      toast.success(
        response.classes.length === 1 ? "Class scheduled" : `${response.classes.length} classes scheduled`,
        response.warnings.length > 0 ? { description: "Check the warnings below." } : undefined,
      );
      setScheduledAt("");
      setPlannedTopic("");
      setNote("");
      invalidateApi("/api/calendar");
      invalidateApi("/api/counsellor/students");
      onScheduled?.();
    } catch (submitError) {
      toastError(submitError, "Could not schedule this class.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="schedule" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-border bg-white p-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Schedule classes</h3>

      <div className="grid gap-4 sm:grid-cols-2">
        {!studentId ? (
          <FormField label="Student" htmlFor="sc-student">
            <Select
              id="sc-student"
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setRequirementId("");
              }}
            >
              <option value="">Select a student</option>
              {students.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.user.name} — {candidate.user.email}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}

        <FormField
          label="Subject"
          htmlFor="sc-requirement"
          hint={
            schedulable.length === 0 && student
              ? "This student has no subject with a teacher assigned yet."
              : "The teacher comes from the enrollment."
          }
        >
          <Select
            id="sc-requirement"
            value={requirementId}
            disabled={!student || schedulable.length === 0}
            onChange={(e) => setRequirementId(e.target.value)}
          >
            <option value="">Select a subject</option>
            {schedulable.map((requirement) => (
              <option key={requirement.id} value={requirement.id}>
                {requirement.subject.name} — {requirement.assignedMentor!.user.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label={isSeries ? "First class — date and time" : "Date and time"} htmlFor="sc-when">
          <Input id="sc-when" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
        </FormField>

        <FormField label="Duration" htmlFor="sc-duration">
          <Select id="sc-duration" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
            {DURATIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          label="Repeat at the same time for"
          htmlFor="sc-period"
          hint={isSeries ? "Every selected day, from the first class, for this long." : "A single class."}
        >
          <Select id="sc-period" value={period} onChange={(e) => setPeriod(e.target.value as SchedulePeriod)}>
            {SCHEDULE_PERIODS.map((value) => (
              <option key={value} value={value}>
                {value === "1D" ? "Just this once" : SCHEDULE_PERIOD_LABELS[value]}
              </option>
            ))}
          </Select>
        </FormField>

        {isSeries ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">On these days</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days of the week">
              {WEEKDAYS.map((label, day) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={daysOfWeek.includes(day)}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    "h-9 w-11 rounded-full border text-xs font-semibold transition-colors duration-150",
                    daysOfWeek.includes(day) ? "border-ink bg-ink text-white" : "border-border text-muted hover:border-ink/40",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">All seven is daily. Untick Sunday for daily except Sunday.</p>
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <FormField
            label="Topic"
            htmlFor="sc-topic"
            hint={
              isSeries
                ? "Optional — applies to every class. Usually left blank and planned per class by the teacher."
                : "Optional — the teacher can set or change it later."
            }
          >
            <Input id="sc-topic" value={plannedTopic} onChange={(e) => setPlannedTopic(e.target.value)} maxLength={200} />
          </FormField>
        </div>

        <div className="sm:col-span-2">
          <FormField label="Note for the class" htmlFor="sc-note">
            <Textarea
              id="sc-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[70px]"
              placeholder="Optional — visible to the student and teacher"
            />
          </FormField>
        </div>
      </div>

      {preview && isSeries ? (
        <div className={cn("rounded-xl p-4 text-sm", tooMany || count === 0 ? "bg-error-soft" : "bg-surface")}>
          {count === 0 ? (
            <p className="font-medium text-error">No classes fall on the selected days in that period.</p>
          ) : tooMany ? (
            <p className="font-medium text-error">
              That&apos;s {count} classes — a timetable can hold at most {MAX_SERIES_LENGTH}.
            </p>
          ) : (
            <p className="text-ink">
              <span className="font-semibold">{count} classes</span> from {formatClassTime(preview[0], timezone)} to{" "}
              {formatClassTime(preview[preview.length - 1], timezone)}. One timetable email goes to the student,
              teacher and any linked parent.
            </p>
          )}
        </div>
      ) : null}

      {unassigned.length > 0 ? (
        <p className="text-xs text-muted">
          Not schedulable yet: {unassigned.map((requirement) => requirement.subject.name).join(", ")} — no teacher
          assigned.
        </p>
      ) : null}


      {result ? (
        <div className="flex flex-col gap-1 rounded-xl bg-lime-soft p-4">
          <p className="text-sm font-semibold text-ink">
            {result.count === 1
              ? "Class scheduled. The student, teacher and any linked parent have been emailed."
              : `Timetable of ${result.count} classes scheduled. Everyone has been sent the timetable.`}
          </p>
          {result.warnings.map((warning) => (
            <p key={warning} className="text-xs text-muted">
              {warning}
            </p>
          ))}
        </div>
      ) : null}

      <Button
        variant="primary-lime"
        size="sm"
        className="w-fit gap-1.5"
        disabled={busy || !requirementId || !scheduledAt || (isSeries && (count === 0 || tooMany))}
        onClick={submit}
      >
        <CalendarPlus className="h-4 w-4" aria-hidden />
        {busy ? "Scheduling…" : isSeries && count > 1 ? `Schedule ${count} classes` : "Schedule class"}
      </Button>
    </div>
  );
}
