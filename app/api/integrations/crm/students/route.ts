import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireServiceToken } from "@/lib/auth/service-token";
import { hashPassword } from "@/lib/auth/password";
import { generateRawToken, hashToken } from "@/lib/auth/tokens";
import { sendEmail } from "@/lib/email/send";
import { studentAccountReadyEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/email/app-url";
import { recordAuditLog } from "@/lib/audit/log";
import { errorResponse } from "@/lib/api/respond";

// Provisions (or, on retry, returns) a real login-capable STUDENT account for
// a student the internal CRM (see Crm/my-app) has enrolled. Called
// server-to-server with a bearer service token — there is no user session to
// check here, the CRM is a separate app/database. Idempotent by email: a
// second call with the same email never creates a duplicate account.
// Every field past name/email is optional, so the CRM's existing payload keeps
// working unchanged. The CRM deliberately cannot assign a teacher or create
// subject requirements: those are the counsellor's enrolled-truth decisions
// (see lib/students/onboarding.ts). subjectsOfInterest stays what it always
// was — the lead-stage wish list.
const bodySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  grade: z.string().optional(),
  subjectsOfInterest: z.array(z.string()).optional(),
  phone: z.string().trim().max(30).optional(),
  whatsapp: z.string().trim().max(30).optional(),
  board: z.string().trim().max(60).optional(),
  school: z.string().trim().max(160).optional(),
  city: z.string().trim().max(80).optional(),
  curriculum: z.string().trim().max(80).optional(),
  learningGoals: z.string().trim().max(2000).optional(),
  preferredTime: z.string().trim().max(120).optional(),
});

export async function POST(request: NextRequest) {
  try {
    requireServiceToken(request.headers.get("authorization"));
    const body = bodySchema.parse(await request.json());
    const email = body.email.toLowerCase().trim();

    const profileFields = {
      grade: body.grade,
      subjectsOfInterest: body.subjectsOfInterest ?? [],
      phone: body.phone,
      whatsapp: body.whatsapp,
      board: body.board,
      school: body.school,
      city: body.city,
      curriculum: body.curriculum,
      learningGoals: body.learningGoals,
      preferredTime: body.preferredTime,
    };

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, studentProfile: { select: { id: true } } },
    });
    if (existing) {
      if (existing.role !== "STUDENT") {
        return NextResponse.json(
          { error: "An account with this email already exists under a different role" },
          { status: 409 },
        );
      }
      // Still idempotent — never a second account for the same email — but a
      // repeat call now refreshes the contact/academic detail the CRM has
      // since collected, instead of discarding it. onboardedAt is untouched:
      // only a counsellor completing onboarding sets that.
      if (existing.studentProfile) {
        await prisma.studentProfile.update({
          where: { id: existing.studentProfile.id },
          data: Object.fromEntries(
            Object.entries(profileFields).filter(([key, value]) =>
              key === "subjectsOfInterest" ? (value as string[]).length > 0 : value !== undefined,
            ),
          ),
        });
      }
      return NextResponse.json({ userId: existing.id, created: false });
    }

    const passwordHash = await hashPassword(generateRawToken());
    const user = await prisma.user.create({
      data: {
        email,
        name: body.name,
        passwordHash,
        role: "STUDENT",
        status: "PENDING_VERIFICATION",
        studentProfile: { create: profileFields },
      },
    });

    const rawReset = generateRawToken();
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawReset),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    const mail = studentAccountReadyEmail({ name: user.name, setPasswordUrl: appUrl(`/reset-password?token=${rawReset}`) });
    await sendEmail({ to: email, subject: mail.subject, html: mail.html });

    await recordAuditLog({
      actorId: null,
      action: "CRM_STUDENT_ACCOUNT_PROVISIONED",
      resourceType: "User",
      resourceId: user.id,
      metadata: { source: "crm" },
    });

    return NextResponse.json({ userId: user.id, created: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
