import type { AiBlogDraft } from "@/lib/generated/prisma/client";
import type { ApprovedOutline, QaReport } from "@/lib/validation/blog-ai";
import type { InternalLink } from "@/lib/blog-ai/markdown";
import { normalizeSourcedFacts, type SourcedFact } from "@/lib/blog-ai/facts";

/**
 * Shapes an AiBlogDraft row for the dashboard. The JSON columns are stored
 * untyped (Prisma `Json`); this is the single place they get narrowed back to
 * the pipeline types so route handlers and the client stay in sync.
 */
export type SerializedDraft = {
  id: string;
  title: string;
  slug: string | null;
  topic: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  searchIntent: AiBlogDraft["searchIntent"];
  targetWordCount: number;
  actualWordCount: number | null;
  outline: ApprovedOutline | null;
  sourcedFacts: SourcedFact[];
  content: string | null;
  metaDescription: string | null;
  faqSchema: { question: string; answer: string }[] | null;
  internalLinks: InternalLink[] | null;
  sourcesUsed: SourcedFact[] | null;
  qaReport: QaReport | null;
  category: string;
  status: AiBlogDraft["status"];
  reviewDueAt: string | null;
  autoApproved: boolean;
  rejectionReason: string | null;
  generationError: string | null;
  coverImageUrl: string | null;
  coverImagePrompt: string | null;
  authorType: AiBlogDraft["authorType"];
  businessContext: Record<string, string> | null;
  tokensUsed: number;
  blogPostId: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function serializeDraft(draft: AiBlogDraft): SerializedDraft {
  return {
    id: draft.id,
    title: draft.title,
    slug: draft.slug,
    topic: draft.topic,
    primaryKeyword: draft.primaryKeyword,
    secondaryKeywords: asStringArray(draft.secondaryKeywords),
    searchIntent: draft.searchIntent,
    targetWordCount: draft.targetWordCount,
    actualWordCount: draft.actualWordCount,
    outline: (draft.outline as ApprovedOutline | null) ?? null,
    sourcedFacts: normalizeSourcedFacts(draft.sourcedFacts),
    content: draft.content,
    metaDescription: draft.metaDescription,
    faqSchema: (draft.faqSchema as { question: string; answer: string }[] | null) ?? null,
    internalLinks: (draft.internalLinks as InternalLink[] | null) ?? null,
    sourcesUsed: draft.sourcesUsed ? normalizeSourcedFacts(draft.sourcesUsed) : null,
    qaReport: (draft.qaReport as QaReport | null) ?? null,
    category: draft.category,
    status: draft.status,
    reviewDueAt: draft.reviewDueAt ? draft.reviewDueAt.toISOString() : null,
    autoApproved: draft.autoApproved,
    rejectionReason: draft.rejectionReason,
    generationError: draft.generationError,
    coverImageUrl: draft.coverImageUrl,
    coverImagePrompt: draft.coverImagePrompt,
    authorType: draft.authorType,
    businessContext: (draft.businessContext as Record<string, string> | null) ?? null,
    tokensUsed: draft.tokensUsed,
    blogPostId: draft.blogPostId,
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
    publishedAt: draft.publishedAt ? draft.publishedAt.toISOString() : null,
  };
}
