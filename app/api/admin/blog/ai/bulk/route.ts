import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { bulkCreateSchema } from "@/lib/validation/blog-ai";
import { resolveBusinessProfile } from "@/lib/blog-ai/businessProfile";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { loadSimilarityCorpus, matchTopic } from "@/lib/blog-ai/similarity";
import { Prisma } from "@/lib/generated/prisma/client";

// Bulk-add: queue many topic rows in one go. No AI is called here — each row
// lands as QUEUED and its outline (stage 1) is generated later, one at a
// time, via POST /api/admin/blog/ai/[id]/generate-outline.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");
    const { items, businessContext, autoApprove, category } = bulkCreateSchema.parse(await request.json());

    const profile = businessContext ? resolveBusinessProfile(businessContext) : null;

    // Near-duplicate warnings (advisory only — we still queue every row).
    // Load the corpus once, then match all items in memory.
    const corpus = await loadSimilarityCorpus();
    const duplicateWarnings: { topic: string; similarTo: string }[] = [];
    for (const item of items) {
      const similar = matchTopic(corpus, item.topic, item.primaryKeyword);
      if (similar.length > 0) {
        duplicateWarnings.push({
          topic: item.topic,
          similarTo: similar.map((s) => `${s.title} (${s.kind}, ${(s.score * 100).toFixed(0)}%)`).join("; "),
        });
      }
    }

    // createManyAndReturn, not $transaction([...create]) — Neon's pooled
    // endpoint is slow to hand over a connection for a batch transaction and
    // trips Prisma's 5s transaction timeout (same reason the blog index page
    // uses Promise.all over $transaction). One INSERT covers all rows here.
    const created = await prisma.aiBlogDraft.createManyAndReturn({
      data: items.map((item) => ({
        topic: item.topic,
        primaryKeyword: item.primaryKeyword,
        secondaryKeywords: item.secondaryKeywords as unknown as Prisma.InputJsonValue,
        searchIntent: item.searchIntent,
        targetWordCount: item.targetWordCount,
        // A row's own category column (if it set one) wins; otherwise the
        // batch-level category from the panel.
        category: item.category && item.category !== "General" ? item.category : category,
        title: "",
        status: "QUEUED" as const,
        autoApproved: autoApprove,
        authorType: "AI" as const,
        authorId: user.id,
        businessContext: profile ? (profile as unknown as Prisma.InputJsonValue) : undefined,
      })),
    });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_TOPICS_QUEUED",
      resourceType: "AiBlogDraft",
      metadata: { count: created.length },
    });

    return NextResponse.json(
      { created: created.length, drafts: created.map(serializeDraft), duplicateWarnings },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
