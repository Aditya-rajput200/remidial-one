import "server-only";
import { prisma } from "@/lib/db/prisma";
import { generateOutline, generateDraft } from "@/lib/blog-ai/pipeline";
import { runQaForDraft } from "@/lib/blog-ai/qa";
import { uniqueBlogAiSlug } from "@/lib/blog-ai/slug";
import { normalizeSourcedFacts } from "@/lib/blog-ai/facts";
import { recordAuditLog } from "@/lib/audit/log";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { Prisma } from "@/lib/generated/prisma/client";

/**
 * Unattended generation, run by the daily cron (app/api/admin/blog/ai/cron).
 * Picks the oldest QUEUED rows that a human has greenlit (autoApproved),
 * runs outline -> draft -> QA on each with no human facts, and leaves them at
 * NEEDS_REVIEW — ready for a human to review and publish. Nothing is
 * auto-published.
 */

export type AutoGenItem = {
  id: string;
  topic: string;
  outcome: "generated" | "outline_failed" | "draft_failed";
  error?: string;
  slug?: string | null;
  qaVerdict?: string | null;
};

export type AutoGenSummary = {
  requested: number;
  generated: number;
  failed: number;
  remaining: number;
  items: AutoGenItem[];
};

export async function runAutoGenerationBatch(actorId: string | null, count: number): Promise<AutoGenSummary> {
  const items: AutoGenItem[] = [];
  let generated = 0;
  let failed = 0;

  for (let n = 0; n < count; n += 1) {
    const draft = await prisma.aiBlogDraft.findFirst({
      where: { status: "QUEUED", autoApproved: true },
      orderBy: { createdAt: "asc" },
    });
    if (!draft) break;

    // Claim it so a concurrent run can't pick the same row.
    await prisma.aiBlogDraft.update({
      where: { id: draft.id },
      data: { status: "GENERATING", generationError: null },
    });

    const secondaryKeywords = Array.isArray(draft.secondaryKeywords) ? (draft.secondaryKeywords as string[]) : [];
    const businessContext = draft.businessContext as Record<string, string> | null;

    // --- stage 1: outline ---
    const outline = await generateOutline({
      topic: draft.topic,
      primaryKeyword: draft.primaryKeyword,
      secondaryKeywords,
      targetWordCount: draft.targetWordCount,
      searchIntent: draft.searchIntent.toLowerCase(),
      businessContext,
    });

    if (!outline.ok) {
      await prisma.aiBlogDraft.update({
        where: { id: draft.id },
        data: {
          status: "GENERATION_FAILED",
          generationError: `Auto outline failed: ${outline.error}`,
          tokensUsed: outline.tokensUsed > 0 ? { increment: outline.tokensUsed } : undefined,
        },
      });
      items.push({ id: draft.id, topic: draft.topic, outcome: "outline_failed", error: outline.error });
      failed += 1;
      continue;
    }

    await prisma.aiBlogDraft.update({
      where: { id: draft.id },
      data: {
        outline: outline.outline as unknown as Prisma.InputJsonValue,
        metaDescription: outline.outline.metaDescription,
        title: outline.outline.titleOptions[0] ?? draft.title,
        tokensUsed: { increment: outline.tokensUsed },
      },
    });

    // --- stage 2: draft (no human-sourced facts — the prompt writes around
    //     or omits anything unverified) ---
    const chosenTitle = outline.outline.titleOptions[0] ?? draft.topic;
    const result = await generateDraft({
      chosenTitle,
      approvedOutline: outline.outline,
      primaryKeyword: draft.primaryKeyword,
      secondaryKeywords,
      targetWordCount: draft.targetWordCount,
      sourcedFacts: normalizeSourcedFacts(draft.sourcedFacts),
      businessContext,
    });

    if (!result.ok) {
      // Keep the outline; drop to OUTLINE_READY so a human can add facts and
      // finish the draft manually.
      await prisma.aiBlogDraft.update({
        where: { id: draft.id },
        data: {
          status: "OUTLINE_READY",
          generationError: `Auto draft failed: ${result.error}`,
          tokensUsed: result.tokensUsed > 0 ? { increment: result.tokensUsed } : undefined,
        },
      });
      items.push({ id: draft.id, topic: draft.topic, outcome: "draft_failed", error: result.error });
      failed += 1;
      continue;
    }

    const slug = draft.slug ?? (await uniqueBlogAiSlug(result.meta.slug || chosenTitle, draft.id));

    await prisma.aiBlogDraft.update({
      where: { id: draft.id },
      data: {
        title: result.meta.title?.trim() || chosenTitle,
        slug,
        content: result.markdown,
        metaDescription: result.meta.metaDescription?.trim() || outline.outline.metaDescription,
        actualWordCount: result.actualWordCount,
        faqSchema: (result.meta.schemaFaq ?? []) as unknown as Prisma.InputJsonValue,
        internalLinks: (result.meta.internalLinks ?? []) as unknown as Prisma.InputJsonValue,
        sourcesUsed: (result.meta.sourcesUsed ?? []) as unknown as Prisma.InputJsonValue,
        status: "NEEDS_REVIEW",
        authorType: "AI",
        generationError: null,
        tokensUsed: { increment: result.tokensUsed },
      },
    });

    // --- stage 3: QA (chained) ---
    const qa = await runQaForDraft(draft.id, result.markdown);

    await recordAuditLog({
      actorId,
      action: "AI_BLOG_AUTO_GENERATED",
      resourceType: "AiBlogDraft",
      resourceId: draft.id,
      metadata: {
        topic: draft.topic,
        qaVerdict: qa.ok ? qa.report.verdict : null,
        tokensUsed: outline.tokensUsed + result.tokensUsed + (qa.ok ? qa.tokensUsed : 0),
      },
    });

    items.push({
      id: draft.id,
      topic: draft.topic,
      outcome: "generated",
      slug,
      qaVerdict: qa.ok ? qa.report.verdict : null,
    });
    generated += 1;
  }

  const remaining = await prisma.aiBlogDraft.count({ where: { status: "QUEUED", autoApproved: true } });

  if (generated > 0) {
    await sendDigest(items.filter((i) => i.outcome === "generated"), remaining).catch((e) =>
      console.warn("[blog-ai] auto-gen digest email failed", e),
    );
  }

  return { requested: count, generated, failed, remaining, items };
}

async function sendDigest(generatedItems: AutoGenItem[], remaining: number): Promise<void> {
  const to = process.env.BLOG_AI_DIGEST_EMAIL?.trim();
  if (!to || generatedItems.length === 0) return;

  const rows = generatedItems
    .map((i) => {
      const url = appUrl(`/admin/blog/ai/${i.id}`);
      const verdict = i.qaVerdict === "READY_TO_PUBLISH" ? "QA: ready" : i.qaVerdict ? "QA: needs revision" : "QA: —";
      return `<li style="margin-bottom:8px;"><a href="${url}">${escapeHtml(i.topic)}</a> — ${verdict}</li>`;
    })
    .join("");

  await sendEmail({
    to,
    subject: `${generatedItems.length} AI blog draft${generatedItems.length === 1 ? "" : "s"} ready to review`,
    html: `
      <p style="font-size:15px;">The daily auto-generation run produced ${generatedItems.length} draft${
        generatedItems.length === 1 ? "" : "s"
      } at NEEDS_REVIEW:</p>
      <ul style="font-size:15px;line-height:1.5;">${rows}</ul>
      <p style="font-size:14px;color:#374151;">${remaining} approved topic${
        remaining === 1 ? "" : "s"
      } still queued for the next runs.</p>
      <p style="font-size:14px;"><a href="${appUrl("/admin/blog/ai?status=NEEDS_REVIEW")}">Review the queue →</a></p>
    `,
  });
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
