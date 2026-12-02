import { createHash } from "node:crypto";

/**
 * Exact-duplicate fingerprint for a question version: type + normalized stem
 * + sorted normalized option-like texts. Normalization folds case, collapses
 * whitespace and strips punctuation that doesn't change meaning in practice
 * ("What is 2+2?" ≡ "what is 2 + 2"), so trivial re-typings collide.
 * Answer keys are deliberately excluded: the same question with a different
 * key is still a duplicate (and probably a mistake worth flagging).
 */
export function normalizeForHash(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s ]+/g, " ")
    .replace(/\s*([+\-*/=×÷<>()])\s*/g, "$1")
    .replace(/[?.!,;:'"`]+/g, "")
    .trim();
}

function optionTexts(content: unknown): string[] {
  if (typeof content !== "object" || content === null) return [];
  const c = content as Record<string, unknown>;
  const lists = [c.options, c.items, c.left, c.right].filter(Array.isArray) as unknown[][];
  return lists
    .flat()
    .map((o) => (typeof o === "object" && o !== null && typeof (o as { text?: unknown }).text === "string" ? (o as { text: string }).text : ""))
    .filter(Boolean)
    .map(normalizeForHash)
    .sort();
}

export function questionContentHash(input: { type: string; text: string; content: unknown }): string {
  const payload = [input.type, normalizeForHash(input.text), ...optionTexts(input.content)].join("\n");
  return createHash("sha256").update(payload).digest("hex");
}
