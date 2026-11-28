"use client";

import { useMemo, useState } from "react";
import { CalendarRange, Check, Pencil } from "lucide-react";
import type { DashboardSession } from "@/lib/data/types";
import { fetchJson } from "@/lib/client/apiCache";
import { zonedParts } from "@/lib/time/platform";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/client/useNow";

function dayKey(iso: string, timeZone: string) {
  const p = zonedParts(new Date(iso), timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * The timetable: every upcoming class grouped by day, with time, subject,
 * who it's with, and the planned topic. Students read it; teachers fill in
 * topics inline (counsellors can too, from the admin calendar) — topics are
 * usually blank when a timetable is first set and get planned as the classes
 * approach.
 */
export function Timetable({
  sessions,
  viewer,
  timezone,
  onTopicSaved,
}: {
  sessions: DashboardSession[];
  viewer: "student" | "mentor";
  timezone: string;
  /** Called after a topic save so the shared dashboard store can refresh. */
  onTopicSaved?: () => void;
}) {
  const [showPast, setShowPast] = useState(false);
  // A class drops off "Upcoming" once it ends; the ticking clock makes that
  // happen without a reload.
  const nowDate = useNow(60_000);

  const groups = useMemo(() => {
    const now = nowDate?.getTime() ?? 0;
    const relevant = sessions
      .filter((s) => s.status !== "cancelled")
      .filter((s) =>
        showPast
          ? true
          : s.status === "upcoming" && new Date(s.date).getTime() + s.durationMinutes * 60_000 > now,
      )
      .sort((a, b) => (showPast ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));

    const map = new Map<string, DashboardSession[]>();
    for (const session of relevant) {
      const key = dayKey(session.date, timezone);
      const list = map.get(key);
      if (list) list.push(session);
      else map.set(key, [session]);
    }
    return [...map.entries()];
  }, [sessions, timezone, showPast, nowDate]);

  const todayKey = nowDate ? dayKey(nowDate.toISOString(), timezone) : "";
  const missingTopics = sessions.filter((s) => s.status === "upcoming" && !s.plannedTopic).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-fit gap-1 rounded-full border border-border bg-white p-1">
          {[
            { key: false, label: "Upcoming" },
            { key: true, label: "All, newest first" },
          ].map((option) => (
            <button
              key={String(option.key)}
              type="button"
              onClick={() => setShowPast(option.key)}
              aria-pressed={showPast === option.key}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150",
                showPast === option.key ? "bg-ink text-white" : "text-muted hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {viewer === "mentor" && missingTopics > 0 ? (
          <Badge tone="outline" className="normal-case">
            {missingTopics} upcoming class{missingTopics === 1 ? "" : "es"} without a topic
          </Badge>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No classes on the timetable"
          description={
            viewer === "student"
              ? "Your counsellor sets your timetable. It'll appear here with each class's subject and topic."
              : "Your timetable appears here once a counsellor schedules classes with your students."
          }
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([key, list]) => {
            const label = new Intl.DateTimeFormat("en-IN", {
              timeZone: timezone,
              weekday: "long",
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date(list[0].date));
            return (
              <section key={key} className="overflow-hidden rounded-2xl border border-border bg-white">
                <header
                  className={cn(
                    "flex items-center justify-between border-b border-border px-4 py-2.5",
                    key === todayKey ? "bg-lime-soft" : "bg-surface",
                  )}
                >
                  <h3 className="text-sm font-semibold text-ink">
                    {key === todayKey ? `Today · ${label}` : label}
                  </h3>
                  <span className="text-xs text-muted">
                    {list.length} class{list.length === 1 ? "" : "es"}
                  </span>
                </header>
                <ul className="divide-y divide-border">
                  {list.map((session) => (
                    <TimetableRow
                      key={session.id}
                      session={session}
                      viewer={viewer}
                      timezone={timezone}
                      onTopicSaved={onTopicSaved}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TimetableRow({
  session,
  viewer,
  timezone,
  onTopicSaved,
}: {
  session: DashboardSession;
  viewer: "student" | "mentor";
  timezone: string;
  onTopicSaved?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [topic, setTopic] = useState(session.plannedTopic ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const start = new Date(session.date);
  const end = new Date(start.getTime() + session.durationMinutes * 60_000);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(d);

  const canEdit = viewer === "mentor" && session.status === "upcoming";

  async function save() {
    setSaving(true);
    setError("");
    try {
      await fetchJson(`/api/classes/${session.id}/topic`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedTopic: topic.trim() || null }),
      });
      setEditing(false);
      onTopicSaved?.();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Couldn't save the topic.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="grid gap-2 px-4 py-3 sm:grid-cols-[140px_1fr_auto] sm:items-center">
      <div className="text-sm">
        <p className="font-semibold text-ink">{fmt(start)}</p>
        <p className="text-xs text-muted">until {fmt(end)}</p>
      </div>

      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">
          {session.subjectName}
          <span className="font-normal text-muted"> · {session.counterpartName}</span>
          {session.bookingStatus === "NO_SHOW" ? <span className="ml-2 text-xs text-error">missed</span> : null}
          {session.status === "completed" && session.bookingStatus !== "NO_SHOW" ? (
            <span className="ml-2 text-xs text-muted">done</span>
          ) : null}
        </p>

        {editing ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={200}
              autoFocus
              aria-label={`Topic for ${session.subjectName} on ${fmt(start)}`}
              placeholder="e.g. Quadratic equations — factorisation"
              onKeyDown={(e) => {
                if (e.key === "Enter") void save();
                if (e.key === "Escape") setEditing(false);
              }}
              className="h-9 min-w-0 flex-1 rounded-lg border border-border px-3 text-sm text-ink focus:border-ink/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-ink px-3 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setTopic(session.plannedTopic ?? "");
              }}
              className="text-xs font-semibold text-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        ) : (
          <p className={cn("mt-0.5 text-sm", session.plannedTopic ? "text-ink" : "text-muted-2")}>
            {session.plannedTopic || "Topic to be announced"}
          </p>
        )}
        {error ? (
          <p role="alert" className="mt-1 text-xs font-medium text-error">
            {error}
          </p>
        ) : null}
      </div>

      {canEdit && !editing ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex h-8 w-fit items-center gap-1 rounded-full border border-border px-3 text-xs font-semibold text-ink hover:border-ink/40"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          {session.plannedTopic ? "Edit topic" : "Add topic"}
        </button>
      ) : null}
    </li>
  );
}
