import "server-only";
import { prisma } from "@/lib/db/prisma";
import { runQaReview } from "@/lib/blog-ai/pipeline";
import { serializeDraft, type SerializedDraft } from "@/lib/blog-ai/serialize";
import { normalizeSourcedFacts } from "@/lib/blog-ai/facts";
import type { QaReport } from "@/lib/validation/blog-ai";
import { Prisma } from "@/lib/generated/prisma/client";
import { headlineChecklist } from "@/lib/blog/headline";

export type QaForDraftResult =
  | { ok: true; draft: SerializedDraft; report: QaReport; tokensUsed: number }
  | { ok: false; error: string; code: string };

/**
 * Runs the stage-3 QA review against a stored draft and persists the report.
 * Shared by POST /qa-review (standalone, re-runnable after manual edits) and
 * POST /generate-draft (chained so the user gets draft + report together).
 *
 * `contentOverride` lets generate-draft pass the just-generated markdown
 * without a second DB read race.
 */
export async function runQaForDraft(draftId: string, contentOverride?: string): Promise<QaForDraftResult> {
  const draft = await prisma.aiBlogDraft.findUnique({ where: { id: draftId } });
  if (!draft) return { ok: false, error: "Draft not found", code: "not_found" };

  const content = contentOverride ?? draft.content;
  if (!content) {
    return { ok: false, error: "This draft has no generated content to review yet.", code: "no_content" };
  }

  const secondaryKeywords = Array.isArray(draft.secondaryKeywords)
    ? (draft.secondaryKeywords as string[])
    : [];
  const sourcedFacts = normalizeSourcedFacts(draft.sourcedFacts);

  const result = await runQaReview({
    fullDraft: content,
    primaryKeyword: draft.primaryKeyword,
    secondaryKeywords,
    targetWordCount: draft.targetWordCount,
    metaDescription: draft.metaDescription ?? "",
    sourcedFacts,
  });

  if (result.ok) {
    // Deterministic Google Discover headline checks ride along with the AI
    // review; a failed one (click-bait, ALL CAPS, guarantees) blocks "ready".
    const headlineRows = headlineChecklist(draft.title || draft.topic);
    result.report.checklist = [...headlineRows, ...result.report.checklist.filter((c) => !c.check.startsWith("Headline (Google Discover)"))];
    if (headlineRows.some((r) => r.status === "fail")) result.report.verdict = "NEEDS_REVISION";
  }

  if (!result.ok) {
    // Still bill the tokens the failed call consumed, if any.
    if (result.tokensUsed > 0) {
      await prisma.aiBlogDraft.update({
        where: { id: draftId },
        data: { tokensUsed: { increment: result.tokensUsed } },
      });
    }
    return { ok: false, error: result.error, code: result.code };
  }

  const updated = await prisma.aiBlogDraft.update({
    where: { id: draftId },
    data: {
      qaReport: result.report as unknown as Prisma.InputJsonValue,
      actualWordCount: result.report.actualWordCount || draft.actualWordCount,
      tokensUsed: { increment: result.tokensUsed },
      // Re-running QA on a rejected/published draft shouldn't silently change
      // its status; only pull a draft/needs_review one into needs_review.
      status: draft.status === "PUBLISHED" || draft.status === "REJECTED" ? draft.status : "NEEDS_REVIEW",
    },
  });

  return { ok: true, draft: serializeDraft(updated), report: result.report, tokensUsed: result.tokensUsed };
}
