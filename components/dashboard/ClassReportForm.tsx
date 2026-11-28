"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Plus, Trash2, Upload } from "lucide-react";
import { fetchJson, invalidateApi } from "@/lib/client/apiCache";
import type { ClassRecord } from "@/lib/classes/reports";
import { ClassRecordHeader } from "@/components/dashboard/ClassRecordView";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/client/useNow";

type Attendance = "PRESENT" | "LATE" | "ABSENT";

type HomeworkDraft = { key: string; title: string; instructions: string; dueAt: string };

const newHomework = (): HomeworkDraft => ({ key: crypto.randomUUID(), title: "", instructions: "", dueAt: "" });

function splitTopics(value: string) {
  return value
    .split(/\n|,/)
    .map((topic) => topic.trim())
    .filter(Boolean);
}

/**
 * The teacher's post-class form: attendance, what was covered, how the
 * student did, homework, and files. Filing it completes the class (ABSENT
 * marks it a no-show) and is what the student's progress report is built
 * from. Re-opening it edits the same report; homework already handed in
 * can't be removed.
 */
export function ClassReportForm({
  record,
  timezone,
  onSaved,
}: {
  record: ClassRecord;
  timezone: string;
  onSaved: () => void;
}) {
  const existing = record.report;
  const now = useNow(30_000);

  const [attendance, setAttendance] = useState<Attendance>(existing?.attendance ?? "PRESENT");
  const [topics, setTopics] = useState(
    existing ? existing.topicsCovered.join("\n") : (record.booking.plannedTopic ?? ""),
  );
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [understanding, setUnderstanding] = useState<number | null>(existing?.understanding ?? null);
  const [participation, setParticipation] = useState<number | null>(existing?.participation ?? null);
  const [score, setScore] = useState<number | null>(record.booking.score);
  const [strengths, setStrengths] = useState(existing?.strengths ?? "");
  const [improvements, setImprovements] = useState(existing?.improvements ?? "");
  const [remarks, setRemarks] = useState(existing?.remarks ?? "");
  const [homework, setHomework] = useState<HomeworkDraft[]>([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteFile, setNoteFile] = useState<File | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const absent = attendance === "ABSENT";

  async function removeExistingHomework(id: string, title: string) {
    if (!window.confirm(`Remove "${title}"? The student will no longer see it.`)) return;
    try {
      await fetchJson(`/api/homework/${id}`, { method: "DELETE" });
      onSaved();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Couldn't remove that homework.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved("");

    const drafts = homework.filter((item) => item.title.trim());

    try {
      const result = await fetchJson<{ status: string; homeworkAdded: number }>(
        `/api/classes/${record.booking.id}/report`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attendance,
            topicsCovered: absent ? [] : splitTopics(topics),
            summary: summary.trim() || undefined,
            understanding: absent ? undefined : (understanding ?? undefined),
            participation: absent ? undefined : (participation ?? undefined),
            score: absent ? undefined : (score ?? undefined),
            strengths: strengths.trim() || undefined,
            improvements: improvements.trim() || undefined,
            remarks: remarks.trim() || undefined,
            homework: drafts.map((item) => ({
              title: item.title.trim(),
              instructions: item.instructions.trim() || undefined,
              dueAt: item.dueAt ? new Date(item.dueAt).toISOString() : undefined,
            })),
          }),
        },
      );

      // Files go through the existing booking-scoped notes upload, so only
      // this class's student can download them (app/api/notes).
      if (noteFile && noteTitle.trim()) {
        const formData = new FormData();
        formData.set("bookingId", record.booking.id);
        formData.set("title", noteTitle.trim());
        formData.set("file", noteFile);
        formData.set("filename", noteFile.name);
        const upload = await fetch("/api/notes", { method: "POST", body: formData });
        if (!upload.ok) {
          const body = await upload.json().catch(() => ({}));
          throw new Error(`Report saved, but the file didn't upload: ${body?.error ?? "unknown error"}`);
        }
      }

      setHomework([]);
      setNoteTitle("");
      setNoteFile(null);
      setSaved(
        existing
          ? "Report updated."
          : result.status === "NO_SHOW"
            ? "Report filed — the class is recorded as missed."
            : "Report filed — the class is now complete and the family has been told.",
      );
      invalidateApi("/api/mentor/reports-due");
      invalidateApi("/api/homework");
      invalidateApi("/api/progress");
      onSaved();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Couldn't save the report.");
    } finally {
      setBusy(false);
    }
  }

  if (!now) return null;
  const started = new Date(record.booking.scheduledAt).getTime() <= now.getTime();

  if (!started) {
    return (
      <div className="flex flex-col gap-5">
        <ClassRecordHeader record={record} timezone={timezone} />
        <p className="rounded-2xl border border-dashed border-border bg-white p-5 text-sm text-muted">
          This class hasn&apos;t started yet. You can file the report once it begins.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <ClassRecordHeader record={record} timezone={timezone} />

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">Attendance</h3>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Attendance">
          {(["PRESENT", "LATE", "ABSENT"] as Attendance[]).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={attendance === value}
              onClick={() => setAttendance(value)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-150",
                attendance === value ? "border-ink bg-ink text-white" : "border-border text-muted hover:border-ink/40",
              )}
            >
              {value === "PRESENT" ? "Present" : value === "LATE" ? "Late" : "Absent"}
            </button>
          ))}
        </div>
        {absent ? (
          <p className="text-xs text-muted">
            The class will be recorded as missed. It still uses one class from the package.
          </p>
        ) : null}
      </section>

      {!absent ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
          <h3 className="text-base font-semibold text-ink">The class</h3>
          <FormField label="Topics covered" htmlFor="rp-topics" hint="One per line, or separated by commas.">
            <Textarea id="rp-topics" value={topics} onChange={(e) => setTopics(e.target.value)} className="min-h-[80px]" />
          </FormField>
          <FormField label="What you did" htmlFor="rp-summary">
            <Textarea id="rp-summary" value={summary} onChange={(e) => setSummary(e.target.value)} className="min-h-[80px]" />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <Scale label="Understanding" max={5} value={understanding} onChange={setUnderstanding} />
            <Scale label="Participation" max={5} value={participation} onChange={setParticipation} />
            <Scale label="Score" max={10} value={score} onChange={setScore} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Strengths" htmlFor="rp-strengths">
              <Textarea id="rp-strengths" value={strengths} onChange={(e) => setStrengths(e.target.value)} className="min-h-[70px]" />
            </FormField>
            <FormField label="Areas to improve" htmlFor="rp-improvements">
              <Textarea
                id="rp-improvements"
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
                className="min-h-[70px]"
              />
            </FormField>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
        <FormField label="Note for the student and parents" htmlFor="rp-remarks" hint="Shown on their dashboard and in the parent email.">
          <Textarea id="rp-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="min-h-[70px]" />
        </FormField>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-ink">Homework</h3>
          <Button
            type="button"
            size="sm"
            variant="secondary-outline"
            className="gap-1.5"
            onClick={() => setHomework((prev) => [...prev, newHomework()])}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add homework
          </Button>
        </div>

        {record.homework.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border">
            {record.homework.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{item.title}</p>
                  <p className="text-xs text-muted">
                    {item.dueAt ? `due ${new Date(item.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ` : ""}
                    {item.status.toLowerCase()}
                  </p>
                </div>
                {item.status === "ASSIGNED" ? (
                  <button
                    type="button"
                    onClick={() => removeExistingHomework(item.id, item.title)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-error-soft hover:text-error"
                    aria-label={`Remove ${item.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                ) : (
                  <Badge tone="outline">handed in</Badge>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        {homework.map((item, index) => (
          <div key={item.key} className="grid gap-3 rounded-xl bg-surface p-4 sm:grid-cols-[1fr_180px_auto]">
            <FormField label={`New homework ${index + 1}`} htmlFor={`hw-title-${item.key}`}>
              <Input
                id={`hw-title-${item.key}`}
                value={item.title}
                onChange={(e) =>
                  setHomework((prev) => prev.map((h) => (h.key === item.key ? { ...h, title: e.target.value } : h)))
                }
                placeholder="e.g. Exercise 4.2, questions 1–10"
              />
            </FormField>
            <FormField label="Due" htmlFor={`hw-due-${item.key}`}>
              <Input
                id={`hw-due-${item.key}`}
                type="date"
                value={item.dueAt}
                onChange={(e) =>
                  setHomework((prev) => prev.map((h) => (h.key === item.key ? { ...h, dueAt: e.target.value } : h)))
                }
              />
            </FormField>
            <button
              type="button"
              onClick={() => setHomework((prev) => prev.filter((h) => h.key !== item.key))}
              className="mt-7 inline-flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-error-soft hover:text-error"
              aria-label={`Discard new homework ${index + 1}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
            <div className="sm:col-span-3">
              <Textarea
                aria-label={`Instructions for new homework ${index + 1}`}
                value={item.instructions}
                onChange={(e) =>
                  setHomework((prev) =>
                    prev.map((h) => (h.key === item.key ? { ...h, instructions: e.target.value } : h)),
                  )
                }
                className="min-h-[60px]"
                placeholder="Instructions (optional)"
              />
            </div>
          </div>
        ))}
        {record.homework.length === 0 && homework.length === 0 ? (
          <p className="text-sm text-muted">No homework for this class.</p>
        ) : null}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">Share notes</h3>
        {record.notes.length > 0 ? (
          <p className="text-xs text-muted">
            Already shared: {record.notes.map((note) => note.title).join(", ")}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Title" htmlFor="rp-note-title">
            <Input id="rp-note-title" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="e.g. Today's worksheet" />
          </FormField>
          <FormField label="File" htmlFor="rp-note-file" hint="PDF, image, text, Word or PowerPoint — up to 20MB">
            <input
              id="rp-note-file"
              type="file"
              onChange={(e) => setNoteFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-ink"
            />
          </FormField>
        </div>
        {noteFile && !noteTitle.trim() ? <p className="text-xs text-error">Give the file a title to share it.</p> : null}
      </section>

      {error ? (
        <p role="alert" className="text-sm font-medium text-error">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="flex items-center gap-2 rounded-xl bg-lime-soft p-3 text-sm font-medium text-ink">
          <CheckCircle2 className="h-4 w-4" aria-hidden />
          {saved}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary-lime" disabled={busy || (Boolean(noteFile) && !noteTitle.trim())} className="gap-1.5">
          <Upload className="h-4 w-4" aria-hidden />
          {busy ? "Saving…" : existing ? "Update report" : "File report and complete class"}
        </Button>
        <Button href="/mentor/dashboard" variant="ghost">
          Back to overview
        </Button>
      </div>
    </form>
  );
}

function Scale({
  label,
  max,
  value,
  onChange,
}: {
  label: string;
  max: number;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">
        {label} <span className="text-xs text-muted">({value ? `${value}/${max}` : "not set"})</span>
      </span>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
        {Array.from({ length: max }, (_, index) => index + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full border text-xs font-medium transition-colors duration-150",
              value === n ? "border-ink bg-ink text-white" : "border-border text-muted hover:border-ink/40",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
