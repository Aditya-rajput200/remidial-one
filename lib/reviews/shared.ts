// Client-safe constants for parent reviews (see prisma ParentReview).

export const REVIEW_SETTINGS_KEY = "reviews.settings";

export type ReviewSettings = {
  /** The "write a review" link from your Google Business Profile (g.page/r/... or search.google.com/local/writereview?placeid=...). */
  googleReviewUrl: string | null;
  /** Email a review link to the family 2 hours to 7 days after a demo class is marked completed. */
  autoAfterDemo: boolean;
  /** Email a review link to the linked parent 30 to 37 days after the student's first completed class. */
  autoFirstMonth: boolean;
};

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = { googleReviewUrl: null, autoAfterDemo: false, autoFirstMonth: false };

export const STAGE_LABEL: Record<string, string> = {
  AFTER_DEMO: "After demo",
  FIRST_MONTH: "After first month",
  MANUAL: "Manual",
};

/** "Priya Sharma" → "Priya S." — the default public name, which the parent can change. */
export function defaultDisplayName(parentName: string): string {
  const parts = parentName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A parent";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** Only accept a Google review URL on a Google host, so the button can never point elsewhere. */
export function isGoogleReviewUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:") return false;
    return h === "g.page" || h === "maps.app.goo.gl" || /^([a-z0-9-]+\.)*google\.(com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})$/.test(h);
  } catch {
    return false;
  }
}
