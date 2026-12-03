"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, X, Plus } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import { AdminBreadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { TeacherMatchList, type TeacherMatch } from "@/components/admin/TeacherMatchList";
import { formatLeadNumber } from "@/lib/leads/stages";
import { buildSlot, formatSlot, WEEKDAYS, type Weekday } from "@/lib/matching/slots";
import { classLabel } from "@/lib/matching/classes";
import { confirmToast, toast, toastError } from "@/lib/toast";

type LeadLite = {
  id: string;
  leadNumber: number;
  studentName: string;
  parentName: string;
  email: string | null;
  classBand: string | null;
  subjects: string[];
  preferredSlots: string[];
  preferredTime: string | null;
  timezone: string | null;
  stage: string;
};
type Options = { subjects: { id: string; name: string }[]; grades: { id: string; name: string }[] };

const sel = "h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink";

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function BookDemoPage(props: PageProps<"/admin/leads/[id]/book-demo">) {
  const { id } = use(props.params);
  // Scheduling a paid booking from Demo bookings: the new demo is linked to it.
  const sp = use(props.searchParams);
  const bookingId = typeof sp.booking === "string" ? sp.booking : null;
  const router = useRouter();
  const { data } = useApi<{ lead: LeadLite }>(`/api/admin/leads/${id}`);
  const { data: options } = useApi<Options>("/api/admin/leads/options");
  const lead = data?.lead;

  const [subjectId, setSubjectId] = useState("");
  const [gradeLabel, setGradeLabel] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [duration, setDuration] = useState(45);
  const [includeAll, setIncludeAll] = useState(false);
  const [mentorId, setMentorId] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [instructions, setInstructions] = useState("");
  const [slotDay, setSlotDay] = useState<"" | Weekday>("");
  const [slotHour, setSlotHour] = useState(17);
  const [saving, setSaving] = useState(false);
  const [initialised, setInitialised] = useState(false);

  // Seed the form from the lead once both lead and catalog have loaded.
  useEffect(() => {
    if (initialised || !lead || !options) return;
    const firstSubject = options.subjects.find((s) => lead.subjects.some((n) => n.toLowerCase() === s.name.toLowerCase()));
    /* eslint-disable react-hooks/set-state-in-effect -- one-time seed from loaded data */
    if (firstSubject) setSubjectId(firstSubject.id);
    setGradeLabel(lead.classBand ?? "");
    setSlots(lead.preferredSlots);
    setInitialised(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialised, lead, options]);

  const matchUrl = useMemo(() => {
    if (!subjectId) return null;
    const p = new URLSearchParams({ subjectId, durationMinutes: String(duration) });
    if (gradeLabel) p.set("classLabel", gradeLabel);
    for (const s of slots) p.append("slot", s);
    if (includeAll) p.set("includeAll", "1");
    return `/api/matching/teachers?${p.toString()}`;
  }, [subjectId, gradeLabel, slots, duration, includeAll]);
  const { data: matches, isValidating } = useApi<{ teachers: TeacherMatch[] }>(matchUrl, { keepPreviousData: true });

  function addSlot() {
    const s = buildSlot(slotDay || null, slotHour);
    if (slots.includes(s)) return;
    if (slots.length >= 3) return toast.error("Up to three preferred slots.");
    setSlots([...slots, s]);
  }

  async function book(allowOutsideHours = false) {
    if (!lead || !mentorId || !start || !subjectId) {
      toast.error("Choose a subject, a teacher and a time.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetchJson<{ demoId: string; warnings: string[]; emails: { to: string; ok: boolean; skipped?: string }[] }>(
        "/api/admin/demos",
        {
          method: "POST",
          body: JSON.stringify({
            leadId: lead.id,
            mentorId,
            subjectId,
            gradeLabel: gradeLabel || null,
            scheduledAt: new Date(start).toISOString(),
            durationMinutes: duration,
            meetingUrl: meetingUrl.trim() || null,
            instructions: instructions.trim() || null,
            allowOutsideHours,
            demoBookingId: bookingId,
          }),
        },
      );
      const failed = res.emails.filter((e) => !e.ok);
      toast.success("Demo booked successfully", {
        description: [
          ...res.warnings,
          failed.length
            ? `The ${failed.map((f) => f.to).join(" and ")} email didn't go out${failed.some((f) => f.skipped) ? " (no email on the lead)" : ""} — retry from the demo card.`
            : "Confirmation emails sent to the family and the teacher.",
        ].join(" "),
      });
      invalidateApi(`/api/admin/leads`);
      invalidateApi(`/api/admin/demos`);
      invalidateApi(`/api/admin/demo-bookings`);
      router.push(bookingId ? `/admin/demo-bookings?open=${bookingId}` : `/admin/leads/${lead.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("outside") && message.includes("declared availability") && !allowOutsideHours) {
        setSaving(false);
        const ok = await confirmToast("That time is outside the teacher's declared hours.", {
          description: "Book anyway only if you've confirmed the time with the teacher.",
          confirmLabel: "Book anyway",
        });
        if (ok) await book(true);
        return;
      }
      toastError(error, "Could not book the demo.");
    } finally {
      setSaving(false);
    }
  }

  if (!lead || !options) {
    return <SkeletonList rows={5} />;
  }

  const name = lead.studentName || lead.parentName;

  return (
    <div className="flex flex-col gap-5">
      <AdminBreadcrumbs
        items={[
          { name: "Leads", path: "/admin/leads" },
          { name: formatLeadNumber(lead.leadNumber), path: `/admin/leads/${lead.id}` },
          { name: "Book a demo", path: `/admin/leads/${lead.id}/book-demo` },
        ]}
      />
      <PageHeader
        title={`Book a demo for ${name}`}
        description="Teachers are ranked by subject, class and the family's preferred timings, using their real calendars."
      />
      {bookingId ? (
        <p className="-mt-3 rounded-xl bg-lime-soft px-4 py-3 text-sm text-ink">
          Scheduling a <strong>paid demo booking</strong> — it moves to &ldquo;Demo scheduled&rdquo; once you book the slot.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5 lg:col-span-1">
          <h2 className="font-semibold text-ink">Requirement</h2>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Subject
            <select className={sel} value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setMentorId(null); setStart(""); }}>
              <option value="">Choose a subject</option>
              {options.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {lead.subjects.length ? <span>Lead asked for: {lead.subjects.join(", ")}</span> : null}
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Class
            <select className={sel} value={gradeLabel} onChange={(e) => setGradeLabel(e.target.value)}>
              <option value="">Not specified</option>
              {gradeLabel && !options.grades.some((g) => g.name === gradeLabel) ? (
                <option value={gradeLabel}>{classLabel(gradeLabel)}</option>
              ) : null}
              {options.grades.map((g) => (
                <option key={g.id} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <div className="text-xs text-muted">
            Preferred timings (in order)
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {slots.length === 0 ? <span className="text-muted-2">None yet{lead.preferredTime ? ` — form said "${lead.preferredTime}"` : ""}</span> : null}
              {slots.map((s, i) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-lime-soft px-2.5 py-1 text-ink">
                  #{i + 1} {formatSlot(s)}
                  <button type="button" aria-label={`Remove ${formatSlot(s)}`} onClick={() => setSlots(slots.filter((x) => x !== s))}>
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <select aria-label="Day" className="h-9 rounded-lg border border-border bg-white px-2 text-sm" value={slotDay} onChange={(e) => setSlotDay(e.target.value as "" | Weekday)}>
                <option value="">Any day</option>
                {WEEKDAYS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select aria-label="Start hour" className="h-9 rounded-lg border border-border bg-white px-2 text-sm" value={slotHour} onChange={(e) => setSlotHour(Number(e.target.value))}>
                {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
                  <option key={h} value={h}>
                    {formatSlot(buildSlot(null, h)).replace(" (any day)", "")}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" variant="secondary-outline" onClick={addSlot}>
                <Plus className="h-4 w-4" aria-hidden /> Add
              </Button>
            </div>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Duration
            <select className={sel} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4" checked={includeAll} onChange={(e) => setIncludeAll(e.target.checked)} />
            Show all teachers, not just subject matches
          </label>
        </section>

        <section className="flex flex-col gap-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Recommended teachers</h2>
            {isValidating ? <span className="text-xs text-muted-2">Checking calendars…</span> : null}
          </div>
          {!subjectId ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">Choose a subject to see matching teachers.</p>
          ) : !matches ? (
            <SkeletonList rows={3} />
          ) : (
            <TeacherMatchList
              teachers={matches.teachers}
              selectedMentorId={mentorId}
              selectedStart={start ? new Date(start).toISOString() : null}
              onPick={(m, s) => {
                setMentorId(m);
                if (s) setStart(toLocalInput(s));
              }}
            />
          )}

          {mentorId ? (
            <div className="sticky bottom-0 flex flex-col gap-3 rounded-2xl border border-ink/20 bg-white p-4 shadow-lg">
              <div className="text-sm text-ink">
                Teacher: <strong>{matches?.teachers.find((t) => t.mentorId === mentorId)?.name}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Date &amp; time (your local time)
                  <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Class link (Google Meet / Zoom)
                  <Input placeholder="https://meet.google.com/…" value={meetingUrl} onChange={(e) => setMeetingUrl(e.target.value)} />
                </label>
              </div>
              <Textarea
                rows={2}
                placeholder="Instructions for the family and teacher (optional)"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                aria-label="Instructions"
              />
              {!lead.email ? (
                <p className="text-xs text-amber-700">This lead has no email — only the teacher will get a confirmation. Add an email on the lead first to notify the family.</p>
              ) : null}
              <div className="flex justify-end">
                <Button variant="primary-lime" size="sm" disabled={saving || !start} onClick={() => book(false)}>
                  <CalendarPlus className="h-4 w-4" aria-hidden /> {saving ? "Booking…" : "Book demo"}
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
