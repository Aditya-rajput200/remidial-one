import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError, UnauthenticatedError } from "@/lib/auth/errors";
import { getCurrentUser } from "@/lib/auth/session.server";
import type { User, WriterProfile } from "@/lib/generated/prisma/client";

/**
 * Writer-studio access. Writers hold no RBAC permission keys: what they may
 * do is decided by their WriterProfile — only APPROVED writers can create or
 * edit posts, and only their own. Anyone signed in can read/submit their own
 * application.
 */

/** The signed-in user plus their writer profile (if any), once per request. */
export const getWriterContext = cache(async (): Promise<{ user: User; profile: WriterProfile | null } | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const profile = await prisma.writerProfile.findUnique({ where: { userId: user.id } });
  return { user, profile };
});

export async function requireWriterUser(): Promise<{ user: User; profile: WriterProfile | null }> {
  const ctx = await getWriterContext();
  if (!ctx) throw new UnauthenticatedError();
  return ctx;
}

export async function requireApprovedWriter(): Promise<{ user: User; profile: WriterProfile }> {
  const { user, profile } = await requireWriterUser();
  if (!profile || profile.status !== "APPROVED") {
    throw new ForbiddenError("Your writer account hasn't been approved yet.");
  }
  return { user, profile };
}

/** Where /write should send this person right now. */
export function writerHomePath(profile: Pick<WriterProfile, "status"> | null): string {
  if (!profile) return "/write/apply";
  return profile.status === "APPROVED" ? "/write/dashboard" : "/write/apply";
}
