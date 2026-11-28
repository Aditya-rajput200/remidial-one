import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { hashPassword } from "@/lib/auth/password";
import { generateRawToken } from "@/lib/auth/tokens";
import { issueStaffOtp, STAFF_OTP_TTL_MINUTES } from "@/lib/auth/staff-otp";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { createStaffSchema, isStaffRole, STAFF_ROLES } from "@/lib/validation/users";
import { parsePagination } from "@/lib/api/pagination";
import { errorResponse } from "@/lib/api/respond";
import type { Prisma } from "@/lib/generated/prisma/client";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("users.read");
    const { searchParams } = request.nextUrl;
    const { limit, offset } = parsePagination(searchParams);
    const q = searchParams.get("q")?.trim();
    const role = searchParams.get("role") ?? "";

    // This section only ever lists staff accounts — students and mentors have
    // their own admin pages. A non-staff ?role= is ignored, not honoured.
    const where: Prisma.UserWhereInput = {
      role: isStaffRole(role) ? role : { in: [...STAFF_ROLES] },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json({ users, total, limit, offset });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Creates a staff account (Admin / Super Admin / Counsellor) in
 * PENDING_VERIFICATION and emails a 6-digit OTP. The account stays inert
 * (unusable random password) until the code is confirmed via
 * POST /api/admin/users/:id/verify-otp, which activates it and emails a
 * set-password link — the admin never chooses or sees the password.
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await requirePermission("users.create");
    const body = createStaffSchema.parse(await request.json());

    // Minting another admin is a privilege escalation path — require the
    // same permission that changing someone's role to admin would.
    if (body.role !== "COUNSELOR" && !(await userHasPermission(admin, "roles.manage"))) {
      return NextResponse.json({ error: "Only a Super Admin can create Admin or Super Admin accounts." }, { status: 403 });
    }

    if (!checkRateLimit(`staff-create:${admin.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError();
    }

    const email = body.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      // Admin-only endpoint, so naming the clash is fine (and necessary).
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        email,
        name: body.name,
        role: body.role,
        status: "PENDING_VERIFICATION",
        passwordHash: await hashPassword(generateRawToken()),
        adminProfile: { create: { title: body.title || null } },
      },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
    });

    const sent = await issueStaffOtp(user);

    await recordAuditLog({
      actorId: admin.id,
      action: "ADMIN_STAFF_CREATED",
      resourceType: "User",
      resourceId: user.id,
      metadata: { role: user.role, email, otpEmailSent: sent.ok },
    });

    return NextResponse.json(
      { user, otpSent: sent.ok, otpTtlMinutes: STAFF_OTP_TTL_MINUTES, emailError: sent.ok ? undefined : sent.reason },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
