// Content that states prices, fees, dates, or "current" figures goes stale.
// On publish we stamp a review-due date on such posts so the admin can filter
// for "needs a freshness check" instead of relying on memory.

const PERISHABLE = /[₹$]\s?\d|Rs\.?\s?\d|\bfees?\b|\bpricing\b|\bprice\b|per (month|year|session|hour)|\b20\d\d\b|this year|current(ly)?\b|latest\b|as of\b/i;

const REVIEW_INTERVAL_MS = 1000 * 60 * 60 * 24 * 30 * 6; // ~6 months

/** Returns a review-due date for perishable content, else null. */
export function computeReviewDueAt(markdown: string, from: Date = new Date()): Date | null {
  if (!PERISHABLE.test(markdown)) return null;
  return new Date(from.getTime() + REVIEW_INTERVAL_MS);
}
