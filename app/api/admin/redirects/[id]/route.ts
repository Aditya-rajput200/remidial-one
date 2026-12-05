import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { clearRedirectCache, RedirectValidationError, validateRedirect } from "@/lib/seo/urlRedirects";

type Ctx = { params: Promise<{ id: string }> };

const updateSchema = z.object({
  source: z.string().min(1).max(600).optional(),
  destination: z.string().min(1).max(1000).optional(),
  statusCode: z.union([z.literal(301), z.literal(302)]).optional(),
  active: z.boolean().optional(),
  note: z.string().max(300).nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;
    const body = updateSchema.parse(await request.json());
    const existing = await prisma.urlRedirect.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Redirect not found" }, { status: 404 });

    const clean = await validateRedirect({
      source: body.source ?? existing.source,
      destination: body.destination ?? existing.destination,
      statusCode: body.statusCode ?? existing.statusCode,
      ignoreId: id,
    });
    if (clean.source !== existing.source) {
      const clash = await prisma.urlRedirect.findUnique({ where: { source: clean.source } });
      if (clash) return NextResponse.json({ error: `${clean.source} already has a redirect.` }, { status: 409 });
    }

    const redirect = await prisma.urlRedirect.update({
      where: { id },
      data: {
        ...clean,
        ...(body.active !== undefined ? { active: body.active } : {}),
        ...(body.note !== undefined ? { note: body.note?.trim() || null } : {}),
      },
    });
    clearRedirectCache();
    await recordAuditLog({
      actorId: user.id,
      action: "REDIRECT_UPDATED",
      resourceType: "UrlRedirect",
      resourceId: id,
      metadata: { source: redirect.source, destination: redirect.destination, statusCode: redirect.statusCode, active: redirect.active },
    });
    return NextResponse.json({ redirect });
  } catch (error) {
    if (error instanceof RedirectValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;
    const existing = await prisma.urlRedirect.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Redirect not found" }, { status: 404 });
    await prisma.urlRedirect.delete({ where: { id } });
    clearRedirectCache();
    await recordAuditLog({
      actorId: user.id,
      action: "REDIRECT_DELETED",
      resourceType: "UrlRedirect",
      resourceId: id,
      metadata: { source: existing.source, destination: existing.destination },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
