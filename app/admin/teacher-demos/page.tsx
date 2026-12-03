"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Copy, Mail, Presentation, Video } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { cn } from "@/lib/cn";
import { toast, toastError } from "@/lib/toast";

type DemoRow = {
  id: string;
  mentorProfileId: string;
  teacherName: string;
  teacherEmail: string;
  applicationStatus: string;
  scheduledAt: string;
  durationMinutes: number | null;
  subject: string | null;
  gradeLabel: string | null;
  topic: string | null;
  result: "PASS" | "FAIL" | "REDEMO_REQUIRED" | null;
  evaluatorName: string | null;
  legacyMeetingLink: string | null;
  opensAt: string;
  closesAt: string;
};

const VIEWS = [
  { key: "upcoming", label: "Upcoming & live" },
  { key: "past", label: "Past / evaluated" },
  { key: "all", label: "All" },
] as const;

function fmt(d: string) {
  return new Date(d).toLocaleString("en-IN", { weekday: "short", dateStyle: "medium", timeStyle: "short" });
}

function roomState(d: DemoRow, now: number): "live" | "soon" | "upcoming" | "ended" {
  const start = new Date(d.scheduledAt).getTime();
  if (now > new Date(d.closesAt).getTime()) return "ended";
  if (now >= new Date(d.opensAt).getTime()) return "live";
  if (start - now < 24 * 60 * 60_000) return "soon";
  return "upcoming";
}

function resultTone(r: DemoRow["result"]): "lime" | "ink" | "outline" {
  return r === "PASS" ? "lime" : r === "FAIL" ? "ink" : "outline";
}

/**
 * Demo Classes dashboard — every teacher demo across applicants, with one-click
 * entry to our own classroom (/demo-room/host/…) and the applicant's link tools.
 */
export default function TeacherDemosPage() {
  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("upcoming");
  const [now, setNow] = useState(() => Date.now());
  const { data } = useApi<{ demos?: DemoRow[]; can?: { manage: boolean } }>(`/api/teacher-demos?view=${view}`, { keepPreviousData: true });
  const rows = data ? (data.demos ?? []) : null;
  const canManage = Boolean(data?.can?.manage);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const liveCount = rows?.filter((d) => !d.result && roomState(d, now) === "live").length ?? 0;
  const todayCount =
    rows?.filter((d) => new Date(d.scheduledAt).toDateString() === new Date(now).toDateString()).length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Teacher Demo Classes"
        description="Applicant demos run in the Remedial One classroom. Join, watch and score them live."
        action={
          <Button href="/admin/teacher-onboarding" variant="secondary-outline" size="sm">
            Teacher Onboarding
          </Button>
        }
      />

      {view === "upcoming" && rows ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Room open now" value={liveCount} highlight={liveCount > 0} />
          <Stat label="Scheduled today" value={todayCount} />
          <Stat label="Awaiting demo / score" value={rows.length} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => setView(v.key)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              view === v.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-border hover:text-ink",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {rows === null ? (
        <SkeletonTable rows={5} cols={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Presentation}
          title={view === "upcoming" ? "No upcoming demos" : "No demos yet"}
          description="Schedule a demo from an applicant's Demo tab in Teacher Onboarding. The teacher gets the classroom link by email."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((d) => (
            <DemoCard key={d.id} d={d} state={roomState(d, now)} canManage={canManage} />
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl border bg-white p-4", highlight ? "border-lime-ink/40" : "border-border")}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
    </div>
  );
}

function DemoCard({ d, state, canManage }: { d: DemoRow; state: ReturnType<typeof roomState>; canManage: boolean }) {
  const [busy, setBusy] = useState(false);
  const base = `/api/teacher-onboarding/${d.mentorProfileId}/demo/${d.id}`;

  async function copyLink() {
    setBusy(true);
    try {
      const r = await fetch(`${base}/room`);
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.demo?.teacherJoinUrl) throw new Error(b.error ?? "Could not get the link");
      await navigator.clipboard.writeText(b.demo.teacherJoinUrl);
      toast.success("Teacher's join link copied");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    try {
      const r = await fetch(`${base}/invite`, { method: "POST" });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error ?? "Could not send the invite");
      toast.success(`Invite re-sent to ${d.teacherEmail}`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const live = state === "live" && !d.result;

  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl border bg-white p-5 sm:flex-row sm:items-center sm:justify-between", live ? "border-lime-ink/50 shadow-sm" : "border-border")}>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/teacher-onboarding/${d.mentorProfileId}`} className="font-semibold text-ink hover:underline">
            {d.teacherName}
          </Link>
          {live ? <Badge tone="lime">Room open</Badge> : null}
          {d.result ? <Badge tone={resultTone(d.result)}>{d.result.replace("_", " ")}</Badge> : state === "ended" ? <Badge tone="outline">Not scored</Badge> : null}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden />
          {fmt(d.scheduledAt)}
          {d.durationMinutes ? ` · ${d.durationMinutes} min` : ""}
        </p>
        <p className="text-sm text-ink">{[d.subject, d.gradeLabel, d.topic].filter(Boolean).join(" · ") || "—"}</p>
        {d.evaluatorName ? <p className="text-xs text-muted">Evaluated by {d.evaluatorName}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          href={`/demo-room/host/${d.mentorProfileId}/${d.id}`}
          target="_blank"
          rel="noreferrer"
          variant={live ? "primary-lime" : "secondary-outline"}
          size="sm"
        >
          <Video className="h-4 w-4" aria-hidden />
          {live ? "Join demo room" : state === "ended" ? "View / score" : "Open demo room"}
        </Button>
        {canManage && state !== "ended" ? (
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={copyLink} aria-label="Copy teacher's join link">
              <Copy className="h-4 w-4" aria-hidden /> Link
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={resend} aria-label="Resend invite email">
              <Mail className="h-4 w-4" aria-hidden /> Resend
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
