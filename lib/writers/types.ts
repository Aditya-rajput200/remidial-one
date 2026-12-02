// Client-safe shapes returned by /api/writer/*.

export type WriterPostRow = {
  id: string;
  slug: string;
  title: string;
  status: "DRAFT" | "IN_REVIEW" | "CHANGES_REQUESTED" | "PUBLISHED";
  category: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  wordCount: number;
};
