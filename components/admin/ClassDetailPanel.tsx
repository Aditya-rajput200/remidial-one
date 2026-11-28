"use client";

import { useState } from "react";
import { CalendarClock, ClipboardList, RotateCcw, XCircle } from "lucide-react";
import { JoinAsModeratorButtons } from "@/components/admin/JoinAsModeratorButtons";
import { fetchJson, invalidateApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { formatClassTime } from "@/lib/time/platform";
import type { CalendarClassDto } from "@/components/admin/ClassCalendar";

const STATUS_TONE: Record<string, "lime" | "ink" | "outline"> = {
  CONFIRMED: "lime",
  PENDING: "outline",
  COMPLETED: "outline",
  CANCELLED: "ink",
  NO_SHOW: "ink",
  RESCHEDULED: "outline",
};

const DURATIONS = [30, 45, 60, 75, 90, 120];

/** A class's full record, with reschedule and cancel for whoever may schedule. */
export function ClassDetailPanel({
  klass,
  timezone,
  canSchedule,
  canModerate,
  onClose,
}: {
  klass: CalendarClassDto;
  timezone: string;
  canSchedule: boolean;
  canModerate: boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(klass.durationMinutes);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isOpen = klass.status === "CONFIRMED" || klass.status === "PENDING";

  async function act(body: unknown) {
    setBusy(true);
    setError("");
    try {
      await fetchJson(`/api/classes/${klass.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      invalidateApi("/api/calendar");
      setMode("view");
      onClose();
    } catch (actError) {
      setError(actError instanceof Error ? actError.message : "Could not update this class.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-border bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-ink">{klass.subject.name}</h3>
            <Badge tone={STATUS_TONE[klass.status] ?? "outline"}>{klass.status}</Badge>
          </div>
          <p className="text-sm text-muted">
            {klass.studentName} with <span className="font-medium text-ink">{klass.mentorName}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink"
        >
          Close
        </button>
      </div>

      <dl className="flex flex-col divide-y divide-border text-sm">
        <Row label="When">{formatClassTime(new Date(klass.scheduledAt), timezone)}</Row>
        <Row label="Topic">{klass.plannedTopic || <span className="text-muted-2">Not set</span>}</Row>
        <Row label="Report">
          {klass.reportFiled
            ? `Filed · ${klass.reportedAttendance === "ABSENT" ? "student absent" : klass.reportedAttendance === "LATE" ? "student late" : "student present"}${
                klass.homeworkCount > 0 ? ` · ${klass.homeworkCount} homework` : ""
              }`
            : "Not filed yet"}
        </Row>
        <Row label="Duration">{klass.durationMinutes} minutes</Row>
        {klass.gradeLabel ? <Row label="Class">{klass.gradeLabel}</Row> : null}
        <Row label="Attendance">
          {klass.attended ? (
            klass.startedAt ? (
              <>
                Joined {formatClassTime(new Date(klass.startedAt), timezone)}
                {klass.endedAt ? ` — ${formatClassTime(new Date(klass.endedAt), timezone)}` : " (still connected)"}
              </>
            ) : (
              "Joined"
            )
          ) : (
            "Nobody has joined"
          )}
        </Row>
        <Row label="Meeting">
          {isOpen ? "Link active for the assigned student and teacher" : "Link inactive"}
        </Row>
        <Row label="Package">
          {klass.packageName ? (
            <>
              {klass.packageName} <span className="text-xs text-muted">({klass.packageStatus.toLowerCase()})</span>
            </>
          ) : (
            "Not covered by a package"
          )}
        </Row>
        {klass.noteCount > 0 ? <Row label="Shared files">{klass.noteCount}</Row> : null}
        {typeof klass.mentorRating === "number" ? <Row label="Score">{klass.mentorRating}/10</Row> : null}
        {klass.scheduledByName ? <Row label="Scheduled by">{klass.scheduledByName}</Row> : null}
        {klass.cancelReason ? <Row label="Cancelled because">{klass.cancelReason}</Row> : null}
        {klass.rescheduleReason ? <Row label="Moved because">{klass.rescheduleReason}</Row> : null}
      </dl>

      {error ? (
        <p role="alert" className="whitespace-pre-line text-sm font-medium text-error">
          {error}
        </p>
      ) : null}

      {mode === "reschedule" ? (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
          <FormField label="New date and time" htmlFor="rs-when">
            <Input id="rs-when" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </FormField>
          <FormField label="Duration" htmlFor="rs-duration">
            <Select id="rs-duration" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
              {DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Reason" htmlFor="rs-reason" hint="Included in the email to the student, parent and teacher.">
            <Textarea id="rs-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[70px]" />
          </FormField>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary-black"
              disabled={busy || !scheduledAt}
              onClick={() =>
                act({
                  action: "reschedule",
                  scheduledAt: new Date(scheduledAt).toISOString(),
                  durationMinutes,
                  reason: reason.trim() || undefined,
                })
              }
            >
              {busy ? "Moving…" : "Confirm new time"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "cancel" ? (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
          <p className="text-xs text-muted">
            The student, teacher and any linked parent are emailed, and the join link stops working.
          </p>
          <FormField label="Reason" htmlFor="cx-reason">
            <Textarea id="cx-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[70px]" />
          </FormField>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary-black"
              disabled={busy || !reason.trim()}
              onClick={() => act({ action: "cancel", reason: reason.trim() })}
            >
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")} disabled={busy}>
              Keep it
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "view" ? (
        <div className="flex flex-wrap gap-2">
          {/* Only offered to admins who can actually enter; anyone else would
              be refused by the token route. */}
          {canModerate && isOpen ? <JoinAsModeratorButtons classId={klass.id} /> : null}
          {canSchedule && isOpen ? (
            <>
              <Button
                size="sm"
                variant="secondary-outline"
                className="gap-1.5"
                onClick={() => {
                  setMode("reschedule");
                  setReason("");
                }}
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Reschedule
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5 text-error hover:bg-error-soft"
                onClick={() => {
                  setMode("cancel");
                  setReason("");
                }}
              >
                <XCircle className="h-4 w-4" aria-hidden />
                Cancel class
              </Button>
            </>
          ) : null}
          <Button href={`/admin/students/${klass.studentId}`} size="sm" variant="ghost" className="gap-1.5">
            <CalendarClock className="h-4 w-4" aria-hidden />
            Student record
          </Button>
          <Button href={`/admin/classes/${klass.id}`} size="sm" variant="ghost" className="gap-1.5">
            <ClipboardList className="h-4 w-4" aria-hidden />
            Session details
          </Button>
        </div>
      ) : null}
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[130px_1fr]">
      <dt className="text-xs uppercase tracking-wide text-muted-2">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}
