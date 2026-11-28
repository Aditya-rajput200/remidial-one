import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { consumeStaffOtp } from "@/lib/auth/staff-otp";
import { generateRawToken, hashToken } from "@/lib/auth/tokens";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { sendEmail } from "@/lib/email/send";
import { staffAccountReadyEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/email/app-url";
import { isStaffRole, verifyStaffOtpSchema } from "@/lib/validation/users";

/**
 * Confirms a staff account's email with the 6-digit OTP, activates it, and
 * emails the new staff member a set-password link.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("users.create");
    const { id } = await params;
    const { otp } = verifyStaffOtpSchema.parse(await request.json());

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, status: true, emailVerifiedAt: true },
    });
    if (!user || !isStaffRole(user.role)) {
      return NextResponse.json({ error: "Staff account not found" }, { status: 404 });
    }
    if (user.status !== "PENDING_VERIFICATION" || user.emailVerifiedAt) {
      return NextResponse.json({ error: "This account is already verified." }, { status: 400 });
    }

    // 5 guesses per 10 minutes per account — with a 6-digit code that keeps
    // brute force impractical even for a hostile admin session.
    if (!checkRateLimit(`staff-otp-verify:${id}`, 5, 10 * 60 * 1000)) {
      throw new RateLimitedError("Too many incorrect attempts. Send a new code and try again in a few minutes.");
    }

    if (!(await consumeStaffOtp(id, otp))) {
      return NextResponse.json({ error: "That code is incorrect or has expired." }, { status: 400 });
    }

    const rawReset = generateRawToken();
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { status: "ACTIVE", emailVerifiedAt: new Date() } }),
      prisma.passwordResetToken.create({
        data: { userId: id, tokenHash: hashToken(rawReset), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      }),
    ]);

    const mail = staffAccountReadyEmail({
      name: user.name,
      role: user.role,
      setPasswordUrl: appUrl(`/reset-password?token=${rawReset}`),
    });
    const sent = await sendEmail({ to: user.email, subject: mail.subject, html: mail.html });

    await recordAuditLog({
      actorId: admin.id,
      action: "ADMIN_STAFF_EMAIL_VERIFIED",
      resourceType: "User",
      resourceId: id,
      metadata: { role: user.role, setPasswordEmailSent: sent.ok },
    });

    return NextResponse.json({ ok: true, setPasswordEmailSent: sent.ok });
  } catch (error) {
    return errorResponse(error);
  }
}
