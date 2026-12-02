import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { requireWriterUser } from "@/lib/writers/auth";
import { uniqueWriterSlug } from "@/lib/writers/slug";
import { writerProfileSchema } from "@/lib/validation/writer";

export async function GET() {
  try {
    const { user, profile } = await requireWriterUser();
    return NextResponse.json({
      profile,
      account: { name: user.name, email: user.email, avatarUrl: user.avatarUrl },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Creates the application, or updates it. Re-submitting a REJECTED
 * application puts it back to PENDING. An APPROVED writer editing their
 * profile stays approved (it's their public author bio); SUSPENDED writers
 * can't edit.
 */
export async function PUT(request: NextRequest) {
  try {
    const { user, profile } = await requireWriterUser();
    const body = writerProfileSchema.parse(await request.json());

    if (profile?.status === "SUSPENDED") {
      return NextResponse.json({ error: "Your writer account is suspended." }, { status: 403 });
    }

    // The author URL is frozen once approved so existing links keep working.
    const slug =
      profile?.status === "APPROVED" ? profile.slug : await uniqueWriterSlug(body.displayName, profile?.id);

    const data = {
      ...body,
      slug,
      avatarUrl: body.avatarUrl ?? null,
      yearsExperience: body.yearsExperience ?? null,
    };

    const resubmitting = profile?.status === "REJECTED";
    const saved = profile
      ? await prisma.writerProfile.update({
          where: { id: profile.id },
          data: { ...data, ...(resubmitting ? { status: "PENDING" as const, reviewNote: null } : {}) },
        })
      : await prisma.writerProfile.create({ data: { ...data, userId: user.id } });

    const isNewApplication = !profile || resubmitting;
    if (isNewApplication) {
      await recordAuditLog({
        actorId: user.id,
        action: "WRITER_APPLICATION_SUBMITTED",
        resourceType: "WriterProfile",
        resourceId: saved.id,
      });
      await notifyPermissionHolders("cms.publish", {
        type: "GENERAL",
        title: "New blog writer application",
        body: `${saved.displayName} — ${saved.headline}`,
        linkUrl: "/admin/blog/writers",
      });
    }

    return NextResponse.json({ profile: saved, submitted: isNewApplication });
  } catch (error) {
    return errorResponse(error);
  }
}
