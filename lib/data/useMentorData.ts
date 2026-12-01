"use client";

import { useCallback, useEffect } from "react";
import { useSession } from "@/lib/auth/SessionProvider";
import { createUserScopedStore } from "@/lib/client/userScopedStore";
import { useLiveRefresh } from "@/lib/client/liveUpdates";
import { bookingToSession, fetchSchedule, updateBookingNotes } from "@/lib/data/bookingAdapter";
import type { AvailabilitySlot, MentorData, MentorProfile } from "@/lib/data/types";

const DAY_NAMES: AvailabilitySlot["day"][] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * The teacher dashboard's shared data: profile (app/api/mentors/me),
 * availability (app/api/mentors/me/availability) and classes
 * (app/api/bookings) — all database-backed. The localStorage demo seed for
 * messages/resources is gone; messaging has its own API (app/api/messages)
 * and shared files are real Notes (app/api/notes).
 *
 * A teacher completes and scores a class by filing its report
 * (app/api/classes/[id]/report, the form at /mentor/classes/[id]/report) —
 * there's deliberately no bare "mark complete" here any more, so every
 * completed class carries the record the progress report is built from.
 * Rescheduling and cancelling are counsellor/admin actions
 * (docs/enhancement-audit-and-plan.md §5.4).
 */
async function fetchProfile(): Promise<MentorProfile | null> {
  const response = await fetch("/api/mentors/me");
  if (!response.ok) return null;
  const body = await response.json();
  return { ...body.profile, languages: (body.profile.languages as string[]).join(", ") };
}

async function fetchAvailability(): Promise<AvailabilitySlot[]> {
  const response = await fetch("/api/mentors/me/availability");
  if (!response.ok) return [];
  const body = await response.json();
  return (body.slots as { dayOfWeek: number; startHour: number; endHour: number }[]).map((s) => ({
    day: DAY_NAMES[s.dayOfWeek],
    startHour: s.startHour,
    endHour: s.endHour,
  }));
}

// One shared copy for every dashboard page: navigating between pages renders
// instantly from memory and refreshes in the background (see userScopedStore).
// Live updates (lib/client/liveUpdates.ts): when this user's classes change
// server-side, reload just the schedule — once per change, however many
// components are using this hook — and skip the update if nothing differs.
let liveScheduleReload: Promise<void> | null = null;
function reloadScheduleLive(userId: string) {
  if (liveScheduleReload) return;
  liveScheduleReload = fetchSchedule()
    .then(({ bookings, timezone }) => {
      const sessions = bookings.map((b) => bookingToSession(b, "mentor"));
      mentorStore.update(userId, (prev) =>
        JSON.stringify(prev.sessions) === JSON.stringify(sessions) && prev.timezone === timezone
          ? prev
          : { ...prev, sessions, timezone },
      );
    })
    .catch(() => {})
    .finally(() => {
      liveScheduleReload = null;
    });
}

const mentorStore = createUserScopedStore<MentorData>();

export function useMentorData() {
  const { session } = useSession();
  const userId = session?.role === "mentor" ? session.id : undefined;
  const data = mentorStore.useData(userId);

  const refetchSessions = useCallback(async () => {
    if (!userId) return;
    const { bookings, timezone } = await fetchSchedule();
    const sessions = bookings.map((b) => bookingToSession(b, "mentor"));
    mentorStore.update(userId, (prev) => ({ ...prev, sessions, timezone }));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void mentorStore.load(userId, async () => {
      const [profile, availability, schedule] = await Promise.all([
        fetchProfile(),
        fetchAvailability(),
        fetchSchedule(),
      ]);
      return {
        profile: profile ?? EMPTY_PROFILE,
        availability,
        sessions: schedule.bookings.map((b) => bookingToSession(b, "mentor")),
        timezone: schedule.timezone,
      };
    });
  }, [userId]);

  useLiveRefresh(() => {
    if (userId) reloadScheduleLive(userId);
  }, ["classes", "homework"]);

  const update = useCallback(
    (updater: (prev: MentorData) => MentorData) => {
      if (!userId) return;
      mentorStore.update(userId, updater);
    },
    [userId],
  );

  const updateSessionNotes = useCallback(
    async (id: string, notes: string) => {
      const ok = await updateBookingNotes(id, notes);
      if (ok) update((prev) => ({ ...prev, sessions: prev.sessions.map((s) => (s.id === id ? { ...s, notes } : s)) }));
      return ok;
    },
    [update],
  );

  const updateProfile = useCallback(
    async (profile: MentorProfile) => {
      const response = await fetch("/api/mentors/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bio: profile.bio,
          qualifications: profile.qualifications,
          teachingStyle: profile.teachingStyle,
          subjectSlugs: profile.subjects.map((s) => s.slug),
          gradeSlugs: profile.grades.map((g) => g.slug),
          languages: profile.languages
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
        }),
      });
      if (!response.ok) return false;
      const body = await response.json();
      update((prev) => ({
        ...prev,
        profile: { ...body.profile, languages: (body.profile.languages as string[]).join(", ") },
      }));
      return true;
    },
    [update],
  );

  const updateAvailability = useCallback(
    async (availability: AvailabilitySlot[]) => {
      const response = await fetch("/api/mentors/me/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slots: availability.map((slot) => ({
            dayOfWeek: DAY_NAMES.indexOf(slot.day),
            startHour: slot.startHour,
            endHour: slot.endHour,
          })),
        }),
      });
      if (!response.ok) return false;
      update((prev) => ({ ...prev, availability }));
      return true;
    },
    [update],
  );

  return {
    data,
    refetchSessions,
    updateSessionNotes,
    updateProfile,
    updateAvailability,
  };
}

const EMPTY_PROFILE: MentorProfile = {
  name: "",
  email: "",
  avatarUrl: null,
  bio: "",
  qualifications: "",
  subjects: [],
  grades: [],
  languages: "",
  teachingStyle: "",
};
