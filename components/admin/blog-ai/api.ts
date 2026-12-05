import type { SerializedDraft } from "@/lib/blog-ai/serialize";
import type { QaReport, ApprovedOutline } from "@/lib/validation/blog-ai";
import type { SourcedFact } from "@/lib/blog-ai/facts";

export type { SerializedDraft, QaReport, ApprovedOutline, SourcedFact };

export type DraftResponse = { draft: SerializedDraft; qaReport?: QaReport | null; qaWarning?: string };
export type SimilarPost = { title: string; slug: string | null; kind: "published" | "draft"; score: number };
export type OutlineResponse = { draft: SerializedDraft; similarPosts: SimilarPost[] };
export type DuplicateWarning = { topic: string; similarTo: string };

const BASE = "/api/admin/blog/ai";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return json as T;
}

export type TopicInput = {
  topic: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  targetWordCount: number;
  searchIntent: string;
  category?: string;
};

async function patch(id: string, body: Record<string, unknown>) {
  const res = await fetch(`${BASE}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
  return json as { draft: SerializedDraft };
}

export const blogAiApi = {
  generateOutline: (input: TopicInput & { businessContext?: Record<string, string> }) =>
    post<OutlineResponse>("/generate-outline", input),

  bulkCreate: (
    items: TopicInput[],
    opts?: { businessContext?: Record<string, string>; autoApprove?: boolean; category?: string },
  ) =>
    post<{ created: number; drafts: SerializedDraft[]; duplicateWarnings: DuplicateWarning[] }>("/bulk", {
      items,
      businessContext: opts?.businessContext,
      autoApprove: opts?.autoApprove ?? false,
      category: opts?.category || "General",
    }),

  generateQueuedOutline: (id: string) =>
    post<{ draft: SerializedDraft; error?: string }>(`/${id}/generate-outline`, {}),

  setAutoApprove: (id: string, autoApproved: boolean) => patch(id, { autoApproved }),

  setCategory: (id: string, category: string) => patch(id, { category }),

  runAutoBatch: (count = 1) =>
    post<{ requested: number; generated: number; failed: number; remaining: number }>(`/cron?count=${count}`, {}),

  generateCover: (id: string, prompt?: string) =>
    post<{ draft: SerializedDraft }>(`/${id}/cover-image`, prompt ? { prompt } : {}),

  uploadCover: async (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    form.append("purpose", "cover"); // server enforces the 1200px Discover minimum
    const up = await fetch("/api/admin/blog/upload", { method: "POST", body: form });
    const upJson = await up.json().catch(() => ({}));
    if (!up.ok) throw new Error(upJson?.error || `Upload failed (${up.status})`);
    return post<{ draft: SerializedDraft }>(`/${id}/cover-image`, { url: upJson.url });
  },

  removeCover: async (id: string) => {
    const res = await fetch(`${BASE}/${id}/cover-image`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
    return json as { draft: SerializedDraft };
  },

  generateDraft: (input: {
    blogPostId: string;
    approvedOutline: ApprovedOutline;
    chosenTitle: string;
    sourcedFacts: SourcedFact[];
  }) => post<DraftResponse>("/generate-draft", input),

  qaReview: (
    blogPostId: string,
    edits?: { content?: string; title?: string; metaDescription?: string },
  ) => post<DraftResponse>("/qa-review", { blogPostId, ...edits }),

  approve: (input: {
    blogPostId: string;
    finalContent?: string;
    finalTitle?: string;
    finalMetaDescription?: string;
    internalLinks?: { anchorText: string; targetUrl: string }[];
  }) => post<{ draft: SerializedDraft; liveUrl: string; indexNow: string }>("/approve", input),

  reject: (blogPostId: string, reason?: string) =>
    post<{ draft: SerializedDraft }>("/reject", { blogPostId, reason }),

  regenerate: (input: { blogPostId: string; stage: "outline" | "draft"; feedback?: string }) =>
    post<DraftResponse>("/regenerate", input),

  get: async (id: string) => {
    const res = await fetch(`${BASE}/${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
    return json as { draft: SerializedDraft; authorName: string | null; liveUrl: string | null };
  },
};
