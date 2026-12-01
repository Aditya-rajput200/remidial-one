"use client";

import { useCallback, useEffect } from "react";
import { useSession } from "@/lib/auth/SessionProvider";
import { createUserScopedStore } from "@/lib/client/userScopedStore";
import { useLiveRefresh } from "@/lib/client/liveUpdates";
import { bookingToSession, fetchSchedule, updateBookingNotes } from "@/lib/data/bookingAdapter";
import type { StudentData, StudentProfile } from "@/lib/data/types";

/**
 * The student dashboard's shared data: profile (app/api/students/me) and
 * classes (app/api/bookings). Both come straight from the database — the
 * localStorage demo seed this hook used to fall back on is gone.
 *
 * There is deliberately no cancel or reschedule here. Scheduling is a
 * counsellor/admin action (see docs/enhancement-audit-and-plan.md §5.4 and
 * app/api/bookings/[id]), so a student can read their schedule and annotate
 * a class, but not change it.
 */
async function fetchProfile(): Promise<StudentProfile | null> {
  const response = await fetch("/api/students/me");
  if (!response.ok) return null;
  const body = await response.json();
  return body.profile as StudentProfile;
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
      const sessions = bookings.map((b) => bookingToSession(b, "student"));
      studentStore.update(userId, (prev) =>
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

const studentStore = createUserScopedStore<StudentData>();

export function useStudentData() {
  const { session } = useSession();
  const userId = session?.role === "student" ? session.id : undefined;
  const data = studentStore.useData(userId);

  const refetchSessions = useCallback(async () => {
    if (!userId) return;
    const { bookings, timezone } = await fetchSchedule();
    const sessions = bookings.map((b) => bookingToSession(b, "student"));
    studentStore.update(userId, (prev) => ({ ...prev, sessions, timezone }));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void studentStore.load(userId, async () => {
      const [profile, schedule] = await Promise.all([fetchProfile(), fetchSchedule()]);
      return {
        profile: profile ?? EMPTY_PROFILE,
        sessions: schedule.bookings.map((b) => bookingToSession(b, "student")),
        timezone: schedule.timezone,
      };
    });
  }, [userId]);

  useLiveRefresh(() => {
    if (userId) reloadScheduleLive(userId);
  }, ["classes", "homework"]);

  const update = useCallback(
    (updater: (prev: StudentData) => StudentData) => {
      if (!userId) return;
      studentStore.update(userId, updater);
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
    async (profile: StudentProfile) => {
      const response = await fetch("/api/students/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grade: profile.grade,
          learningGoals: profile.learningGoals,
          preferredTime: profile.preferredTime,
          subjectsOfInterest: profile.subjectsOfInterest,
        }),
      });
      if (!response.ok) return false;
      const body = await response.json();
      update((prev) => ({ ...prev, profile: body.profile }));
      return true;
    },
    [update],
  );

  return { data, refetchSessions, updateSessionNotes, updateProfile };
}

// Rendered only in the brief window where /api/students/me fails but classes
// load — the profile page shows its own error state rather than demo values.
const EMPTY_PROFILE: StudentProfile = {
  name: "",
  email: "",
  avatarUrl: null,
  grade: "",
  subjectsOfInterest: [],
  learningGoals: "",
  preferredTime: "",
};
