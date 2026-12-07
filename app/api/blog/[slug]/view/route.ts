import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { errorResponse } from "@/lib/api/respond";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    if (!checkRateLimit(`blog-view:${ip}`, 60, 60_000)) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const { slug } = await params;
    const result = await prisma.blogPost.updateMany({
      where: { slug, status: "PUBLISHED" },
      data: { viewCount: { increment: 1 } },
    });
    return result.count ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}
