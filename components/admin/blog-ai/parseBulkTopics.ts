import type { TopicInput } from "./api";

const INTENTS = ["INFORMATIONAL", "COMMERCIAL", "LOCAL", "TRANSACTIONAL"];

export type ParseResult = { items: TopicInput[]; errors: string[] };

/**
 * Parses the bulk-add textarea. One topic per line; columns separated by a
 * tab (paste from a spreadsheet) or a pipe `|`:
 *
 *   topic | primary keyword | secondary, keywords | word count | intent | category
 *
 * Only the first two columns are required. A `category` in column 6 overrides
 * the batch-level category. Lines starting with `#` and blank lines are ignored.
 */
export function parseBulkTopics(raw: string): ParseResult {
  const items: TopicInput[] = [];
  const errors: string[] = [];

  raw.split(/\r?\n/).forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    const cols = trimmed.split(/\t|\s*\|\s*/).map((c) => c.trim());
    const [topic, primaryKeyword, secondaryRaw, wordCountRaw, intentRaw, categoryRaw] = cols;
    const lineNo = idx + 1;

    if (!topic || topic.length < 3) {
      errors.push(`Line ${lineNo}: topic is missing or too short`);
      return;
    }
    if (!primaryKeyword || primaryKeyword.length < 2) {
      errors.push(`Line ${lineNo}: primary keyword is missing`);
      return;
    }

    const secondaryKeywords = (secondaryRaw ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 15);

    let targetWordCount = 1000;
    if (wordCountRaw) {
      const n = Number(wordCountRaw.replace(/[^\d]/g, ""));
      if (n >= 300 && n <= 5000) targetWordCount = n;
      else if (wordCountRaw.trim()) errors.push(`Line ${lineNo}: word count "${wordCountRaw}" ignored (use 300–5000)`);
    }

    let searchIntent = "INFORMATIONAL";
    if (intentRaw) {
      const up = intentRaw.toUpperCase();
      if (INTENTS.includes(up)) searchIntent = up;
      else errors.push(`Line ${lineNo}: intent "${intentRaw}" ignored (informational/commercial/local/transactional)`);
    }

    const category = categoryRaw ? categoryRaw.slice(0, 60) : undefined;

    items.push({ topic, primaryKeyword, secondaryKeywords, targetWordCount, searchIntent, category });
  });

  if (items.length > 50) {
    errors.push(`Only the first 50 of ${items.length} rows will be queued.`);
    items.length = 50;
  }

  return { items, errors };
}
