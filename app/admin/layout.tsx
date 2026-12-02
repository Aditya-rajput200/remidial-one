import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { toPublicUser } from "@/lib/auth/public-user";
import { toClientSession, type ApiRole } from "@/lib/auth/session";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { AdminShell } from "@/components/dashboard/AdminShell";
import { DashboardShellSkeleton } from "@/components/dashboard/DashboardShellSkeleton";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// The layout itself does no I/O: the authorization check lives in <AdminGate>
// behind a Suspense boundary, so the admin frame streams immediately instead
// of the whole response waiting on the session query. Children only render
// after the gate passes, so nothing is exposed pre-auth.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

// Real server-side authorization, not the client-side DashboardGate the
// student/mentor dashboards use — the admin panel must not depend on
// client-trusted checks. Every admin API route additionally enforces its own
// specific permission via lib/auth/rbac.ts; this gate only covers coarse
// access to the /admin route tree.
async function AdminGate({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();

  if (!user) redirect("/login?redirect=/admin");
  // Every non-STUDENT/MENTOR/PARENT role gets into the coarse /admin tree —
  // CONTENT_MANAGER for the blog CMS, SUPPORT_AGENT for /admin/inquiries,
  // FINANCE_MANAGER/MODERATOR for their respective areas. Access to any
  // specific page or action within /admin is still bounded by the
  // fine-grained permission check each API route performs individually; this
  // gate only keeps ordinary end users out.
  if (["STUDENT", "MENTOR", "PARENT", "WRITER"].includes(user.role)) redirect("/");

  // Seeding the session here saves the top bar (and BlogEditor's role check)
  // a client-side /api/auth/me round trip. Same mapping /api/auth/me's
  // consumers apply, so behavior is unchanged — including for roles the
  // client Role union doesn't model yet (e.g. COUNSELOR).
  const publicUser = toPublicUser(user);
  const initialSession = toClientSession({ ...publicUser, role: publicUser.role as ApiRole });

  return (
    <SessionProvider initialSession={initialSession}>
      <AdminShell>{children}</AdminShell>
    </SessionProvider>
  );
}
