import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { issueStaffOtp, STAFF_OTP_TTL_MINUTES } from "@/lib/auth/staff-otp";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { isStaffRole } from "@/lib/validation/users";

/** Re-sends the email OTP for a staff account that hasn't been verified yet. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("users.create");
    const { id } = await params;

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

    // Each send also invalidates the previous code, so this caps both email
    // spam to the recipient and fresh brute-force windows.
    if (!checkRateLimit(`staff-otp-send:${id}`, 5, 60 * 60 * 1000)) {
      throw new RateLimitedError("Too many codes sent for this account. Try again in an hour.");
    }

    const sent = await issueStaffOtp(user);
    await recordAuditLog({
      actorId: admin.id,
      action: "ADMIN_STAFF_OTP_RESENT",
      resourceType: "User",
      resourceId: id,
      metadata: { otpEmailSent: sent.ok },
    });

    if (!sent.ok) {
      return NextResponse.json(
        {
          error:
            sent.reason === "not_configured"
              ? "Email isn't configured on this server (RESEND_API_KEY missing), so the code couldn't be sent."
              : "The verification email couldn't be sent. Please try again.",
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, otpTtlMinutes: STAFF_OTP_TTL_MINUTES });
  } catch (error) {
    return errorResponse(error);
  }
}
