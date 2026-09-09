import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { parsePagination } from "@/lib/api/pagination";
import { errorResponse } from "@/lib/api/respond";
import { listQuerySchema } from "@/lib/validation/blog-ai";
import type { Prisma } from "@/lib/generated/prisma/client";

// Paginated, filterable by status, newest-touched first.
export async function GET(request: NextRequest) {
  try {
    await requirePermission("cms.read");
    const { searchParams } = request.nextUrl;
    const { limit, offset } = parsePagination(searchParams);
    const { status } = listQuerySchema.parse({ status: searchParams.get("status") ?? undefined });
    const freshnessDue = searchParams.get("freshness") === "due";
    // "Ready to publish" — generated, QA-passed, awaiting a human push.
    const readyToPublish = searchParams.get("ready") === "1";
    const category = searchParams.get("category")?.trim() || undefined;

    const where: Prisma.AiBlogDraftWhereInput = {
      ...(status ? { status } : {}),
      ...(category ? { category } : {}),
      ...(freshnessDue ? { status: "PUBLISHED", reviewDueAt: { not: null, lte: new Date() } } : {}),
      ...(readyToPublish
        ? { status: "NEEDS_REVIEW", qaReport: { path: ["verdict"], equals: "READY_TO_PUBLISH" } }
        : {}),
    };

    const [drafts, total, categoryGroups] = await Promise.all([
      prisma.aiBlogDraft.findMany({
        where,
        orderBy: [{ category: "asc" }, { updatedAt: "desc" }],
        take: limit,
        skip: offset,
        select: {
          id: true,
          title: true,
          slug: true,
          topic: true,
          primaryKeyword: true,
          category: true,
          status: true,
          generationError: true,
          reviewDueAt: true,
          autoApproved: true,
          actualWordCount: true,
          targetWordCount: true,
          tokensUsed: true,
          authorType: true,
          createdAt: true,
          updatedAt: true,
          publishedAt: true,
          blogPostId: true,
          qaReport: true,
        },
      }),
      prisma.aiBlogDraft.count({ where }),
      // Every distinct category in use (unfiltered) — populates the picker.
      prisma.aiBlogDraft.groupBy({ by: ["category"], orderBy: { category: "asc" } }),
    ]);

    const rows = drafts.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
      publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
      reviewDueAt: d.reviewDueAt ? d.reviewDueAt.toISOString() : null,
      qaVerdict: (d.qaReport as { verdict?: string } | null)?.verdict ?? null,
      qaReport: undefined,
    }));

    return NextResponse.json({
      drafts: rows,
      total,
      limit,
      offset,
      categories: categoryGroups.map((g) => g.category),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
