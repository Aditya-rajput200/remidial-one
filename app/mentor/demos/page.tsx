"use client";

import { useState } from "react";
import { CalendarClock, ExternalLink, Presentation } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { useNow } from "@/lib/client/useNow";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { classLabel } from "@/lib/matching/classes";
import { toast, toastError } from "@/lib/toast";

type Demo = {
  id: string;
  status: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string | null;
  instructions: string | null;
  gradeLabel: string | null;
  teacherFeedback: string | null;
  teacherRating: number | null;
  subject: { name: string };
  studentName: string;
  requirement: string | null;
};

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function MentorDemosPage() {
  const { data, refresh } = useApi<{ demos: Demo[] }>("/api/mentor/demos");
  const nowDate = useNow(60_000);
  const now = nowDate?.getTime() ?? 0;
  const upcoming = data?.demos.filter((d) => d.status === "SCHEDULED" && new Date(d.scheduledAt).getTime() + d.durationMinutes * 60_000 > now).reverse() ?? [];
  const past = data?.demos.filter((d) => !upcoming.includes(d)) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Demo classes" description="Trial classes with prospective students. Add your feedback after each demo — the counsellor uses it to recommend next steps." />
      {!data ? (
        <SkeletonList rows={3} />
      ) : data.demos.length === 0 ? (
        <EmptyState icon={Presentation} title="No demo classes" description="When a counsellor books a demo with you, it appears here and in your email." />
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-ink">Upcoming</h2>
            {upcoming.length === 0 ? <p className="text-sm text-muted-2">Nothing upcoming.</p> : null}
            {upcoming.map((d) => (
              <DemoCard key={d.id} demo={d} onSaved={refresh} />
            ))}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-ink">Past</h2>
            {past.length === 0 ? <p className="text-sm text-muted-2">No past demos yet.</p> : null}
            {past.map((d) => (
              <DemoCard key={d.id} demo={d} onSaved={refresh} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function DemoCard({ demo, onSaved }: { demo: Demo; onSaved: () => Promise<unknown> }) {
  const now = useNow(60_000);
  const started = now !== null && new Date(demo.scheduledAt).getTime() <= now.getTime();
  const [note, setNote] = useState(demo.teacherFeedback ?? "");
  const [rating, setRating] = useState<number | "">(demo.teacherRating ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!note.trim()) return toast.error("Write a short note.");
    setSaving(true);
    try {
      await fetchJson(`/api/mentor/demos/${demo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ teacherFeedback: note.trim(), teacherRating: rating === "" ? null : rating }),
      });
      toast.success("Feedback saved");
      await onSaved();
    } catch (error) {
      toastError(error, "Could not save your feedback.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-2xl border border-border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-semibold text-ink">
            {demo.subject.name} demo with {demo.studentName}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
            <CalendarClock className="h-4 w-4" aria-hidden /> {fmt(demo.scheduledAt)} · {demo.durationMinutes} min
            {demo.gradeLabel ? ` · ${classLabel(demo.gradeLabel)}` : ""}
          </div>
          {demo.requirement ? <p className="mt-1 text-sm text-ink">Requirement: {demo.requirement}</p> : null}
          {demo.instructions ? <p className="mt-1 text-xs text-muted">{demo.instructions}</p> : null}
          {demo.status === "NO_SHOW" ? <p className="mt-1 text-xs text-error">Marked as a no-show by the counsellor.</p> : null}
        </div>
        {demo.meetingUrl && demo.status === "SCHEDULED" ? (
          <Button href={demo.meetingUrl} target="_blank" rel="noopener noreferrer" size="sm" variant="primary-lime">
            <ExternalLink className="h-4 w-4" aria-hidden /> Join
          </Button>
        ) : null}
      </div>
      {started ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="How did it go? Level, gaps you noticed, what you'd recommend." aria-label="Your feedback" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-muted">
              Student readiness
              <select className="h-9 rounded-lg border border-border bg-white px-2 text-sm" value={rating} onChange={(e) => setRating(e.target.value ? Number(e.target.value) : "")}>
                <option value="">—</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} / 5</option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="primary-black" disabled={saving} onClick={save}>
              {demo.teacherFeedback ? "Update feedback" : "Submit feedback"}
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
