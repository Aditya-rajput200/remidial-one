// Shared shapes + normalisers for sourced facts. `AiBlogDraft.sourcedFacts`
// moved from `string[]` to `{ fact, sourceUrl? }[]`; legacy rows still hold
// plain strings, so every read coerces.

export type SourcedFact = { fact: string; sourceUrl?: string };
export type FactNeeded = { description: string; sourceHint?: string };

/** Coerces a stored `sourcedFacts` value (new objects OR legacy strings) to SourcedFact[]. */
export function normalizeSourcedFacts(value: unknown): SourcedFact[] {
  if (!Array.isArray(value)) return [];
  const out: SourcedFact[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const fact = entry.trim();
      if (fact) out.push({ fact });
    } else if (entry && typeof entry === "object" && typeof (entry as SourcedFact).fact === "string") {
      const fact = (entry as SourcedFact).fact.trim();
      if (!fact) continue;
      const url = typeof (entry as SourcedFact).sourceUrl === "string" ? (entry as SourcedFact).sourceUrl!.trim() : "";
      out.push(url ? { fact, sourceUrl: url } : { fact });
    }
  }
  return out;
}

/** Coerces a stored `outline.factsNeeded` value (new objects OR legacy strings). */
export function normalizeFactsNeeded(value: unknown): FactNeeded[] {
  if (!Array.isArray(value)) return [];
  const out: FactNeeded[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const description = entry.trim();
      if (description) out.push({ description });
    } else if (entry && typeof entry === "object" && typeof (entry as FactNeeded).description === "string") {
      const description = (entry as FactNeeded).description.trim();
      if (!description) continue;
      const hint = typeof (entry as FactNeeded).sourceHint === "string" ? (entry as FactNeeded).sourceHint!.trim() : "";
      out.push(hint ? { description, sourceHint: hint } : { description });
    }
  }
  return out;
}

/**
 * Builds a "## Sources" markdown block from facts that carry a source URL —
 * appended to the article on publish. Reader trust + citability by AI answer
 * engines. Returns "" when no fact has a URL.
 */
export function sourcesMarkdownBlock(facts: SourcedFact[]): string {
  const withUrls = facts.filter((f) => f.sourceUrl && /^https?:\/\//i.test(f.sourceUrl));
  if (withUrls.length === 0) return "";
  const items = withUrls.map((f) => {
    let host = f.sourceUrl!;
    try {
      host = new URL(f.sourceUrl!).host.replace(/^www\./, "");
    } catch {
      /* keep raw */
    }
    const label = f.fact.length > 90 ? `${f.fact.slice(0, 89).trimEnd()}…` : f.fact;
    return `- ${label} — [${host}](${f.sourceUrl})`;
  });
  return `\n\n## Sources\n\n${items.join("\n")}\n`;
}

/** Renders sourced facts for a prompt: numbered, with source in parentheses. */
export function factsBlockForPrompt(facts: SourcedFact[]): string {
  if (facts.length === 0) {
    return "(none supplied — do not invent any facts, statistics, prices, dates, quotes, or third-party claims)";
  }
  return facts
    .map((f, i) => `${i + 1}. ${f.fact}${f.sourceUrl ? ` (source: ${f.sourceUrl})` : " (no source URL — treat as general knowledge, do not cite)"}`)
    .join("\n");
}
