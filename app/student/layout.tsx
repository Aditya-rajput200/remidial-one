import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { toPublicUser } from "@/lib/auth/public-user";
import type { Session } from "@/lib/auth/session";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { DashboardGate } from "@/components/dashboard/DashboardGate";
import { DashboardShellSkeleton } from "@/components/dashboard/DashboardShellSkeleton";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// The layout itself does no I/O: the session check lives in <StudentGate>
// behind a Suspense boundary, so the dashboard frame (DashboardShellSkeleton)
// streams to the browser immediately — on hard reloads and on navigation into
// /student — instead of the whole response waiting on the session query.
// Children only render after the gate passes, so nothing leaks pre-auth.
export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <StudentGate>{children}</StudentGate>
    </Suspense>
  );
}

// Resolves the session server-side (one DB query) so the dashboard renders
// with a known session on first paint instead of the client fetching
// /api/auth/me itself and blocking on a second round trip before the page's
// own data hook can even start.
async function StudentGate({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/student/dashboard");
  if (user.role !== "STUDENT") redirect("/");

  const publicUser = toPublicUser(user);
  const initialSession: Session = {
    id: publicUser.id,
    name: publicUser.name,
    avatarUrl: publicUser.avatarUrl,
    email: publicUser.email,
    role: "student",
    status: publicUser.status,
    emailVerifiedAt: publicUser.emailVerifiedAt ? publicUser.emailVerifiedAt.toISOString() : null,
  };

  return (
    <SessionProvider initialSession={initialSession}>
      <DashboardGate role="student">{children}</DashboardGate>
    </SessionProvider>
  );
}
