import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { toPublicUser } from "@/lib/auth/public-user";
import { toClientSession, type ApiRole } from "@/lib/auth/session";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { DashboardShellSkeleton } from "@/components/dashboard/DashboardShellSkeleton";
import { WriterStudioProvider } from "@/components/writer/WriterStudioContext";
import { WriterShell } from "@/components/writer/WriterShell";
import { getWriterContext, writerHomePath } from "@/lib/writers/auth";
import { canPublishDirectly } from "@/lib/writers/posts";

export const metadata: Metadata = {
  title: "Writer Studio",
  robots: { index: false, follow: false },
};

// The blog writer studio — deliberately separate from /admin. Same streaming
// pattern as the other dashboards: the frame paints immediately, the gate
// (session + APPROVED writer profile) runs behind Suspense.
export default function WriterStudioLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <WriterGate>{children}</WriterGate>
    </Suspense>
  );
}

async function WriterGate({ children }: { children: ReactNode }) {
  const ctx = await getWriterContext();
  if (!ctx) redirect("/write");
  const { user, profile } = ctx;
  if (!profile || profile.status !== "APPROVED") redirect(writerHomePath(profile));

  const publicUser = toPublicUser(user);
  const initialSession = toClientSession({
    ...publicUser,
    name: profile.displayName,
    avatarUrl: profile.avatarUrl ?? publicUser.avatarUrl,
    role: publicUser.role as ApiRole,
  });

  return (
    <SessionProvider initialSession={initialSession}>
      <WriterStudioProvider value={{ displayName: profile.displayName, slug: profile.slug, trusted: canPublishDirectly(profile) }}>
        <WriterShell>{children}</WriterShell>
      </WriterStudioProvider>
    </SessionProvider>
  );
}
