// Client-safe (no "server-only") mapping of pipeline enums to UI labels and
// Badge tones. Imported by both the dashboard list and the review wizard.

import type { Badge } from "@/components/ui/Badge";

type BadgeTone = Parameters<typeof Badge>[0]["tone"];

export const AI_BLOG_STATUS_META: Record<
  "QUEUED" | "GENERATING" | "GENERATION_FAILED" | "DRAFT" | "OUTLINE_READY" | "NEEDS_REVIEW" | "PUBLISHED" | "REJECTED",
  { label: string; tone: BadgeTone }
> = {
  QUEUED: { label: "Queued", tone: "outline" },
  GENERATING: { label: "Generating…", tone: "outline-lime" },
  GENERATION_FAILED: { label: "Generation failed", tone: "outline" },
  DRAFT: { label: "Draft", tone: "outline" },
  OUTLINE_READY: { label: "Outline ready", tone: "outline-lime" },
  NEEDS_REVIEW: { label: "Needs review", tone: "outline-lime" },
  PUBLISHED: { label: "Published", tone: "lime" },
  REJECTED: { label: "Rejected", tone: "outline" },
};

export const SEARCH_INTENT_LABELS: Record<string, string> = {
  INFORMATIONAL: "Informational",
  COMMERCIAL: "Commercial",
  LOCAL: "Local",
  TRANSACTIONAL: "Transactional",
};

/** Which wizard step a draft should open on, given its status. */
export function stepForStatus(status: string): 1 | 2 | 3 {
  if (status === "OUTLINE_READY") return 2;
  if (status === "NEEDS_REVIEW" || status === "PUBLISHED" || status === "REJECTED") return 3;
  return 1;
}

/** A queue row that still needs its stage-1 outline run. */
export function isQueued(status: string): boolean {
  return status === "QUEUED" || status === "GENERATING" || status === "GENERATION_FAILED";
}
