import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

const paramsSchema = z.object({ id: z.string().min(1).max(100) });
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const videoTypes = ["video/mp4", "video/webm", "video/quicktime"];

/** Issues restricted direct-upload tokens for a teacher's public profile media. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("mentors.approve");
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ error: "Profile uploads are not configured. Set BLOB_READ_WRITE_TOKEN." }, { status: 503 });
    }
    const { id } = paramsSchema.parse(await context.params);
    const mentor = await prisma.mentorProfile.findUnique({ where: { id }, select: { id: true } });
    if (!mentor) return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (clientPayload !== "image" && clientPayload !== "video") throw new Error("Choose a valid profile media type.");
        const kind = clientPayload;
        if (!pathname.startsWith(`${id}/profile-${kind}/`)) throw new Error("Invalid profile media path.");
        return {
          allowedContentTypes: kind === "image" ? imageTypes : videoTypes,
          maximumSizeInBytes: kind === "image" ? 5 * 1024 * 1024 : 100 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
