"use client";

import { Star, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";

export type SlotStatus = "AVAILABLE" | "OCCUPIED" | "FULL" | "OUTSIDE_HOURS" | "NOT_DECLARED" | "INVALID";

export type TeacherMatch = {
  mentorId: string;
  name: string;
  accountActive: boolean;
  subjects: string[];
  gradeBands: string[];
  teachesSubject: boolean;
  teachesClass: boolean | null;
  availabilityDeclared: boolean;
  activeStudents: number;
  maxStudents: number | null;
  atCapacity: boolean;
  weeklyBookedHours: number;
  maxHoursPerWeek: number | null;
  averageRating: number | null;
  ratingCount: number;
  slots: { slot: string; label: string; status: SlotStatus; nextStart: string | null; nextStartLabel: string | null }[];
  alternativeStart: string | null;
  alternativeStartLabel: string | null;
  priority: 1 | 2 | 3 | null;
  reasons: string[];
};

const SLOT_STYLE: Record<SlotStatus, string> = {
  AVAILABLE: "border-lime bg-lime-soft text-ink hover:bg-lime/20",
  OCCUPIED: "border-error/30 bg-error-soft text-error",
  FULL: "border-border bg-surface text-muted line-through",
  OUTSIDE_HOURS: "border-border bg-surface text-muted",
  NOT_DECLARED: "border-dashed border-border bg-white text-muted",
  INVALID: "border-border bg-white text-muted",
};
const SLOT_WORD: Record<SlotStatus, string> = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  FULL: "Full",
  OUTSIDE_HOURS: "Outside hours",
  NOT_DECLARED: "Hours not declared",
  INVALID: "Unreadable slot",
};
const PRIORITY_LABEL: Record<number, string> = {
  1: "Best match — first preferred slot",
  2: "Good match — another preferred slot",
  3: "Suitable — alternative time",
};

/**
 * Ranked teacher cards with per-slot availability. Clicking a green slot (or
 * the alternative time) hands back a concrete start time and the teacher.
 */
export function TeacherMatchList({
  teachers,
  selectedMentorId,
  selectedStart,
  onPick,
  pickLabel = "Select",
}: {
  teachers: TeacherMatch[];
  selectedMentorId?: string | null;
  selectedStart?: string | null;
  onPick: (mentorId: string, start: string | null) => void;
  pickLabel?: string;
}) {
  if (teachers.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
        No onboarded teacher lists this subject yet. Turn on &ldquo;Show all teachers&rdquo;, or add the subject to a
        teacher&apos;s profile.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {teachers.map((t) => {
        const selected = t.mentorId === selectedMentorId;
        return (
          <li
            key={t.mentorId}
            className={cn(
              "rounded-xl border bg-white p-4 transition-colors",
              selected ? "border-ink ring-2 ring-lime/40" : "border-border",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted">
                  <UserRound className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{t.name}</span>
                    {t.priority ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          t.priority === 1 ? "bg-lime text-white" : t.priority === 2 ? "bg-lime-soft text-ink" : "bg-surface text-muted",
                        )}
                      >
                        {PRIORITY_LABEL[t.priority]}
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted">Not a subject match</span>
                    )}
                    {t.atCapacity ? <span className="rounded-full bg-error-soft px-2 py-0.5 text-[11px] text-error">Full</span> : null}
                    {!t.accountActive ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">Can&apos;t sign in yet</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {t.subjects.join(", ") || "No subjects listed"}
                    {t.gradeBands.length ? ` · ${t.gradeBands.join(", ")}` : ""}
                  </div>
                  <ul className="mt-2 flex flex-col gap-0.5 text-xs text-ink">
                    {t.reasons.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="text-right text-xs text-muted">
                {t.averageRating != null ? (
                  <div className="flex items-center justify-end gap-1 text-ink">
                    <Star className="h-3.5 w-3.5 fill-current text-amber-500" aria-hidden />
                    {t.averageRating} <span className="text-muted">({t.ratingCount})</span>
                  </div>
                ) : (
                  <div>No reviews yet</div>
                )}
                <div>
                  {t.weeklyBookedHours}h booked this week{t.maxHoursPerWeek ? ` / ${t.maxHoursPerWeek}h` : ""}
                </div>
              </div>
            </div>

            {t.slots.length > 0 || t.alternativeStart ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {t.slots.map((s, i) => {
                  const pickable = s.status === "AVAILABLE" && s.nextStart;
                  const isSel = selected && pickable && selectedStart === s.nextStart;
                  return (
                    <button
                      key={s.slot}
                      type="button"
                      disabled={!pickable}
                      onClick={() => pickable && onPick(t.mentorId, s.nextStart)}
                      className={cn(
                        "rounded-lg border px-3 py-1.5 text-left text-xs transition-colors disabled:cursor-not-allowed",
                        SLOT_STYLE[s.status],
                        isSel && "ring-2 ring-ink",
                      )}
                      title={SLOT_WORD[s.status]}
                    >
                      <span className="block font-medium">
                        #{i + 1} {s.label}
                      </span>
                      <span className="block">{pickable ? `Next: ${s.nextStartLabel}` : SLOT_WORD[s.status]}</span>
                    </button>
                  );
                })}
                {t.alternativeStart && !t.slots.some((s) => s.status === "AVAILABLE") ? (
                  <button
                    type="button"
                    onClick={() => onPick(t.mentorId, t.alternativeStart)}
                    className={cn(
                      "rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-left text-xs text-sky-900 hover:bg-sky-100",
                      selected && selectedStart === t.alternativeStart && "ring-2 ring-ink",
                    )}
                  >
                    <span className="block font-medium">Alternative slot</span>
                    <span className="block">{t.alternativeStartLabel}</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => onPick(t.mentorId, null)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium",
                  selected ? "border-ink bg-ink text-white" : "border-border text-ink hover:border-ink/40",
                )}
              >
                {selected ? "Selected" : `${pickLabel} ${t.name.split(" ")[0]}`}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
