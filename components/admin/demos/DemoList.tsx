"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, ExternalLink, MailWarning, RotateCcw, XCircle, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { fetchJson } from "@/lib/client/apiCache";
import { useNow } from "@/lib/client/useNow";
import { confirmToast, toast, toastError } from "@/lib/toast";
import { classLabel } from "@/lib/matching/classes";
import { formatLeadNumber } from "@/lib/leads/stages";
import { formatDate } from "@/components/admin/leads/LeadUi";
import { cn } from "@/lib/cn";

export type DemoRow = {
  id: string;
  demoNumber: number;
  status: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  meetingUrl: string | null;
  instructions?: string | null;
  gradeLabel: string | null;
  createdAt: string;
  completedAt: string | null;
  cancelReason: string | null;
  counselorFeedback: string | null;
  teacherFeedback: string | null;
  teacherRating: number | null;
  familyFeedback: string | null;
  familyRating: number | null;
  nextAction: string | null;
  mentor: { id: string; user: { name: string } };
  subject: { id: string; name: string };
  bookedBy: { name: string } | null;
  lead?: {
    id: string;
    leadNumber: number;
    studentName: string;
    parentName: string;
    phone: string;
    email: string | null;
    stage: string;
    assignedCounselor: { id: string; name: string } | null;
  };
  failedEmails?: { id: string; toEmail: string }[];
};

const STATUS_STYLE: Record<string, string> = {
  SCHEDULED: "bg-amber-50 text-amber-800 border-amber-200",
  COMPLETED: "bg-lime-soft text-ink border-lime/40",
  NO_SHOW: "bg-error-soft text-error border-error/30",
  CANCELLED: "bg-surface text-muted border-border",
  RESCHEDULED: "bg-surface text-muted border-border",
};
const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "Booked",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  CANCELLED: "Cancelled",
  RESCHEDULED: "Rescheduled",
};

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Demo cards with their lifecycle actions. Shared by the lead page (one
 * lead's demos) and the Demo Bookings page (all demos, with the lead shown).
 */
export function DemoList({
  demos,
  canManage,
  onChanged,
  showLead = true,
}: {
  demos: DemoRow[];
  canManage: boolean;
  onChanged: () => void | Promise<void>;
  showLead?: boolean;
}) {
  if (demos.length === 0) {
    return <p className="text-sm text-muted-2">No demo classes yet.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {demos.map((demo) => (
        <DemoCard key={demo.id} demo={demo} canManage={canManage} onChanged={onChanged} showLead={showLead} />
      ))}
    </ul>
  );
}

function DemoCard({
  demo,
  canManage,
  onChanged,
  showLead,
}: {
  demo: DemoRow;
  canManage: boolean;
  onChanged: () => void | Promise<void>;
  showLead: boolean;
}) {
  const [panel, setPanel] = useState<null | "complete" | "reschedule" | "feedback" | "cancel">(null);
  const [busy, setBusy] = useState(false);
  const now = useNow(30_000);
  const started = now !== null && new Date(demo.scheduledAt).getTime() <= now.getTime();
  const scheduled = demo.status === "SCHEDULED";
  const held = demo.status === "COMPLETED" || demo.status === "NO_SHOW";

  async function act(body: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      const res = await fetchJson<{ emails?: { to: string; ok: boolean; skipped?: string }[]; warnings?: string[] }>(
        `/api/admin/demos/${demo.id}`,
        { method: "PATCH", body: JSON.stringify(body) },
      );
      const failed = res.emails?.filter((e) => !e.ok) ?? [];
      toast.success(success, {
        description:
          failed.length > 0
            ? `Saved, but the ${failed.map((f) => f.to).join(" and ")} email didn't go out${failed.some((f) => f.skipped) ? " (no email on the lead)" : ""}.`
            : res.warnings?.join(" ") || undefined,
      });
      setPanel(null);
      await onChanged();
    } catch (error) {
      toastError(error, "Could not update the demo.");
    } finally {
      setBusy(false);
    }
  }

  async function retry(logId: string) {
    setBusy(true);
    try {
      await fetchJson(`/api/admin/email-logs/${logId}/retry`, { method: "POST" });
      toast.success("Email sent");
      await onChanged();
    } catch (error) {
      toastError(error, "Still couldn't send it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[demo.status] ?? "border-border")}
            >
              {STATUS_LABEL[demo.status] ?? demo.status}
            </span>
            <span className="text-xs text-muted-2">D-{String(demo.demoNumber).padStart(4, "0")}</span>
          </div>
          <div className="mt-1.5 font-medium text-ink">
            {demo.subject.name}
            {demo.gradeLabel ? <span className="text-muted"> · {classLabel(demo.gradeLabel)}</span> : null} with{" "}
            <Link href={`/admin/mentors/${demo.mentor.id}`} className="underline-offset-4 hover:underline">
              {demo.mentor.user.name}
            </Link>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
            <CalendarClock className="h-4 w-4" aria-hidden />
            {formatDate(demo.scheduledAt, true)} · {demo.durationMinutes} min · {demo.mode.toLowerCase()}
          </div>
          {showLead && demo.lead ? (
            <div className="mt-1 text-sm">
              <Link href={`/admin/leads/${demo.lead.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                {demo.lead.studentName || demo.lead.parentName}
              </Link>
              <span className="text-xs text-muted-2"> · {formatLeadNumber(demo.lead.leadNumber)} · {demo.lead.phone}</span>
              <div className="text-xs text-muted">Counsellor: {demo.lead.assignedCounselor?.name ?? "unassigned"}</div>
            </div>
          ) : null}
          {demo.cancelReason ? <p className="mt-1 text-xs text-muted">Reason: {demo.cancelReason}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {demo.meetingUrl ? (
            <Button href={demo.meetingUrl} target="_blank" rel="noopener noreferrer" size="sm" variant="secondary-outline">
              <ExternalLink className="h-4 w-4" aria-hidden /> Class link
            </Button>
          ) : scheduled ? (
            <span className="self-center text-xs text-amber-700">No class link yet</span>
          ) : null}
        </div>
      </div>

      {demo.failedEmails && demo.failedEmails.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-error-soft p-2.5 text-xs text-error">
          <MailWarning className="h-4 w-4" aria-hidden />
          Confirmation not delivered to {demo.failedEmails.map((e) => e.toEmail).join(", ")}.
          {canManage
            ? demo.failedEmails.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  disabled={busy}
                  onClick={() => retry(e.id)}
                  className="font-semibold underline underline-offset-2"
                >
                  Retry {e.toEmail}
                </button>
              ))
            : null}
        </div>
      ) : null}

      {held || demo.teacherFeedback ? (
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <FeedbackBox title="Counsellor" text={demo.counselorFeedback} />
          <FeedbackBox title="Teacher" text={demo.teacherFeedback} rating={demo.teacherRating} />
          <FeedbackBox title="Family" text={demo.familyFeedback} rating={demo.familyRating} />
          {demo.nextAction ? (
            <p className="text-xs text-ink sm:col-span-3">
              <strong>Next step:</strong> {demo.nextAction}
            </p>
          ) : null}
        </div>
      ) : null}

      {canManage ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
          {scheduled ? (
            <>
              <Button
                size="sm"
                variant="primary-black"
                disabled={busy || !started}
                title={started ? undefined : "Available once the demo's start time has passed"}
                onClick={() => setPanel(panel === "complete" ? null : "complete")}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden /> Demo completed
              </Button>
              <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => setPanel(panel === "reschedule" ? null : "reschedule")}>
                <RotateCcw className="h-4 w-4" aria-hidden /> Reschedule
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPanel(panel === "cancel" ? null : "cancel")}>
                <XCircle className="h-4 w-4" aria-hidden /> Cancel
              </Button>
            </>
          ) : null}
          {held ? (
            <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => setPanel(panel === "feedback" ? null : "feedback")}>
              <MessageSquareText className="h-4 w-4" aria-hidden /> Edit feedback
            </Button>
          ) : null}
        </div>
      ) : null}

      {panel === "complete" ? <CompletePanel demo={demo} busy={busy} onSubmit={(b) => act({ action: "complete", ...b }, b.outcome === "COMPLETED" ? "Demo marked completed" : "Marked as no-show")} /> : null}
      {panel === "feedback" ? <FeedbackPanel demo={demo} busy={busy} onSubmit={(b) => act({ action: "feedback", ...b }, "Feedback saved")} /> : null}
      {panel === "cancel" ? <CancelPanel busy={busy} onSubmit={(reason) => act({ action: "cancel", reason }, "Demo cancelled")} /> : null}
      {panel === "reschedule" ? <ReschedulePanel demo={demo} busy={busy} onSubmit={(b) => act({ action: "reschedule", ...b }, "Demo rescheduled")} /> : null}
    </li>
  );
}

function FeedbackBox({ title, text, rating }: { title: string; text: string | null; rating?: number | null }) {
  return (
    <div className="rounded-lg bg-surface p-2.5">
      <div className="flex items-center justify-between text-xs text-muted-2">
        <span>{title}</span>
        {rating ? <span className="text-ink">{"★".repeat(rating)}{"☆".repeat(5 - rating)}</span> : null}
      </div>
      <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{text || <span className="text-muted-2">Not recorded</span>}</p>
    </div>
  );
}

type FeedbackBody = {
  counselorFeedback: string | null;
  familyFeedback: string | null;
  familyRating: number | null;
  nextAction: string | null;
};

function FeedbackFields({ demo, value, onChange }: { demo: DemoRow; value: FeedbackBody; onChange: (v: FeedbackBody) => void }) {
  void demo;
  return (
    <>
      <Textarea
        rows={2}
        placeholder="Counsellor's notes on the demo"
        value={value.counselorFeedback ?? ""}
        onChange={(e) => onChange({ ...value, counselorFeedback: e.target.value || null })}
        aria-label="Counsellor feedback"
      />
      <Textarea
        rows={2}
        placeholder="What the parent / student said"
        value={value.familyFeedback ?? ""}
        onChange={(e) => onChange({ ...value, familyFeedback: e.target.value || null })}
        aria-label="Family feedback"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Family rating
          <select
            className="h-9 rounded-lg border border-border bg-white px-2 text-sm"
            value={value.familyRating ?? ""}
            onChange={(e) => onChange({ ...value, familyRating: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">—</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
        <Input
          className="h-9 flex-1"
          placeholder="Next step (e.g. send package options, book a second demo)"
          value={value.nextAction ?? ""}
          onChange={(e) => onChange({ ...value, nextAction: e.target.value || null })}
          aria-label="Next action"
        />
      </div>
    </>
  );
}

function CompletePanel({
  demo,
  busy,
  onSubmit,
}: {
  demo: DemoRow;
  busy: boolean;
  onSubmit: (b: FeedbackBody & { outcome: "COMPLETED" | "NO_SHOW" }) => void;
}) {
  const [v, setV] = useState<FeedbackBody>({
    counselorFeedback: demo.counselorFeedback,
    familyFeedback: demo.familyFeedback,
    familyRating: demo.familyRating,
    nextAction: demo.nextAction,
  });
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3">
      <FeedbackFields demo={demo} value={v} onChange={setV} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onSubmit({ ...v, outcome: "NO_SHOW" })}>
          Student didn&apos;t attend
        </Button>
        <Button size="sm" variant="primary-black" disabled={busy} onClick={() => onSubmit({ ...v, outcome: "COMPLETED" })}>
          Mark completed
        </Button>
      </div>
    </div>
  );
}

function FeedbackPanel({ demo, busy, onSubmit }: { demo: DemoRow; busy: boolean; onSubmit: (b: FeedbackBody) => void }) {
  const [v, setV] = useState<FeedbackBody>({
    counselorFeedback: demo.counselorFeedback,
    familyFeedback: demo.familyFeedback,
    familyRating: demo.familyRating,
    nextAction: demo.nextAction,
  });
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3">
      <FeedbackFields demo={demo} value={v} onChange={setV} />
      <div className="flex justify-end">
        <Button size="sm" variant="primary-black" disabled={busy} onClick={() => onSubmit(v)}>
          Save feedback
        </Button>
      </div>
    </div>
  );
}

function ReschedulePanel({
  demo,
  busy,
  onSubmit,
}: {
  demo: DemoRow;
  busy: boolean;
  onSubmit: (b: { scheduledAt: string; meetingUrl: string | null; reason?: string; allowOutsideHours?: boolean }) => void;
}) {
  const [when, setWhen] = useState(toLocalInput(demo.scheduledAt));
  const [url, setUrl] = useState(demo.meetingUrl ?? "");
  const [reason, setReason] = useState("");

  async function submit(allowOutsideHours = false) {
    if (!when) return;
    if (allowOutsideHours) {
      const ok = await confirmToast("Book outside the teacher's declared hours?", {
        description: "Only do this if you've confirmed the time with the teacher.",
        confirmLabel: "Book anyway",
      });
      if (!ok) return;
    }
    onSubmit({ scheduledAt: new Date(when).toISOString(), meetingUrl: url.trim() || null, reason: reason.trim() || undefined, allowOutsideHours });
  }

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3">
      <p className="text-xs text-muted">
        Same teacher, new time. To change teacher, cancel this demo and book a new one from the lead.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="New date and time" />
        <Input placeholder="Meeting link (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Meeting link" />
      </div>
      <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => submit(true)}>
          Outside declared hours…
        </Button>
        <Button size="sm" variant="primary-black" disabled={busy} onClick={() => submit(false)}>
          Move demo
        </Button>
      </div>
    </div>
  );
}

function CancelPanel({ busy, onSubmit }: { busy: boolean; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row">
      <Input
        className="flex-1"
        placeholder="Why is this demo being cancelled? (sent to the family and teacher)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label="Cancellation reason"
      />
      <Button size="sm" variant="primary-black" disabled={busy || !reason.trim()} onClick={() => onSubmit(reason.trim())}>
        Cancel demo
      </Button>
    </div>
  );
}
