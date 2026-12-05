import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { clearRedirectCache, RedirectValidationError, validateRedirect } from "@/lib/seo/urlRedirects";

const createSchema = z.object({
  source: z.string().min(1).max(600),
  destination: z.string().min(1).max(1000),
  statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
  note: z.string().max(300).optional(),
});

/** Every runtime redirect, newest first. */
export async function GET() {
  try {
    await requirePermission("cms.read");
    const redirects = await prisma.urlRedirect.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ redirects });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");
    const body = createSchema.parse(await request.json());
    const clean = await validateRedirect(body);

    const existing = await prisma.urlRedirect.findUnique({ where: { source: clean.source } });
    if (existing) {
      return NextResponse.json({ error: `${clean.source} already redirects to ${existing.destination}. Edit that one instead.` }, { status: 409 });
    }

    const redirect = await prisma.urlRedirect.create({
      data: { ...clean, note: body.note?.trim() || null, kind: "MANUAL", createdById: user.id },
    });
    clearRedirectCache();
    await recordAuditLog({
      actorId: user.id,
      action: "REDIRECT_CREATED",
      resourceType: "UrlRedirect",
      resourceId: redirect.id,
      metadata: { source: redirect.source, destination: redirect.destination, statusCode: redirect.statusCode },
    });
    return NextResponse.json({ redirect }, { status: 201 });
  } catch (error) {
    if (error instanceof RedirectValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return errorResponse(error);
  }
}
