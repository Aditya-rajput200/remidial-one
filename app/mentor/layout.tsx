import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth/session.server";
import { toPublicUser } from "@/lib/auth/public-user";
import type { Session } from "@/lib/auth/session";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { DashboardGate } from "@/components/dashboard/DashboardGate";
import { MentorOnboardingShell } from "@/components/dashboard/MentorOnboardingShell";
import { DashboardShellSkeleton } from "@/components/dashboard/DashboardShellSkeleton";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// The layout itself does no I/O: the session + approval checks live in
// <MentorGate> behind a Suspense boundary, so the dashboard frame streams to
// the browser immediately instead of the whole response waiting on two DB
// queries. Children only render after the gate passes.
export default function MentorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <MentorGate>{children}</MentorGate>
    </Suspense>
  );
}

// Resolves the session server-side so the dashboard renders with a known
// session on first paint instead of the client fetching /api/auth/me itself.
async function MentorGate({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/mentor/dashboard");
  if (user.role !== "MENTOR") redirect("/");

  const publicUser = toPublicUser(user);
  const initialSession: Session = {
    id: publicUser.id,
    name: publicUser.name,
    avatarUrl: publicUser.avatarUrl,
    email: publicUser.email,
    role: "mentor",
    status: publicUser.status,
    emailVerifiedAt: publicUser.emailVerifiedAt ? publicUser.emailVerifiedAt.toISOString() : null,
  };

  // Teachers whose application hasn't been approved only get the onboarding
  // view — the full dashboard stays locked until MentorProfile.status is
  // ACTIVE (set by app/api/teacher-onboarding/[id]/verify on approval).
  const mentorProfile = await prisma.mentorProfile.findUnique({
    where: { userId: user.id },
    select: { status: true },
  });
  const approved = mentorProfile?.status === "ACTIVE";

  return (
    <SessionProvider initialSession={initialSession}>
      {approved ? (
        <DashboardGate role="mentor">{children}</DashboardGate>
      ) : (
        <MentorOnboardingShell>{children}</MentorOnboardingShell>
      )}
    </SessionProvider>
  );
}
