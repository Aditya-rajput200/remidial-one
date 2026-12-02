export type ReviewStatus = "DRAFT" | "PENDING_REVIEW" | "NEEDS_CHANGES" | "APPROVED";

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  DRAFT: "Not reviewed",
  PENDING_REVIEW: "In review",
  NEEDS_CHANGES: "Changes requested",
  APPROVED: "Reviewed",
};

export const REVIEW_STATUS_TONE: Record<ReviewStatus, "lime" | "ink" | "outline" | "outline-lime"> = {
  DRAFT: "outline",
  PENDING_REVIEW: "outline-lime",
  NEEDS_CHANGES: "ink",
  APPROVED: "lime",
};
