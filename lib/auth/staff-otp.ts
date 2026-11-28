import "server-only";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/auth/tokens";
import { sendEmail, type SendEmailResult } from "@/lib/email/send";
import { staffOtpEmail } from "@/lib/email/templates";

/**
 * Email-OTP verification for staff accounts (Admin / Super Admin / Counsellor)
 * created from the admin "Users & Roles" section.
 *
 * Reuses the existing EmailVerificationToken table (no schema change): the
 * 6-digit code is never stored, only `hashToken("staff-otp:<userId>:<code>")`.
 * Binding the userId into the hash keeps the unique `tokenHash` column
 * collision-free across users and means a code is only valid for its own
 * account. Brute force is bounded by the per-user rate limit in the
 * verify route (a 6-digit code + 10-minute expiry + 5 attempts).
 */

export const STAFF_OTP_TTL_MINUTES = 10;

function otpHash(userId: string, code: string) {
  return hashToken(`staff-otp:${userId}:${code}`);
}

/** Invalidates any outstanding code for the user, then issues and emails a fresh one. */
export async function issueStaffOtp(user: {
  id: string;
  name: string;
  email: string;
  role: string;
}): Promise<SendEmailResult> {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const now = new Date();

  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: otpHash(user.id, code),
        expiresAt: new Date(now.getTime() + STAFF_OTP_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  const mail = staffOtpEmail({ name: user.name, code, role: user.role, ttlMinutes: STAFF_OTP_TTL_MINUTES });
  return sendEmail({ to: user.email, subject: mail.subject, html: mail.html });
}

/** Consumes the code if it matches the user's live OTP. Returns false otherwise. */
export async function consumeStaffOtp(userId: string, code: string): Promise<boolean> {
  const token = await prisma.emailVerificationToken.findUnique({ where: { tokenHash: otpHash(userId, code) } });
  if (!token || token.userId !== userId || token.usedAt || token.expiresAt <= new Date()) return false;

  // Conditional update so two concurrent submits of the same code can't both win.
  const { count } = await prisma.emailVerificationToken.updateMany({
    where: { id: token.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1;
}
