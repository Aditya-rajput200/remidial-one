export type BlogQuestionAnswer = { question: string; answer: string };

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function answerPairsInSection(html: string): BlogQuestionAnswer[] {
  const pairs: BlogQuestionAnswer[] = [];
  const headingPattern = /<h3\b[^>]*>([\s\S]*?)<\/h3>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  for (const match of html.matchAll(headingPattern)) {
    const question = plainText(match[1]);
    const answer = plainText(match[2]);
    if (question.endsWith("?") && answer.length >= 20 && answer.length <= 1200) {
      pairs.push({ question, answer });
    }
  }
  return pairs;
}

/** Extract FAQs only from a visible FAQ section, never from unrelated question headings. */
export function extractVisibleFaqs(html: string): BlogQuestionAnswer[] {
  const headings = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
  const result: BlogQuestionAnswer[] = [];
  for (const [index, heading] of headings.entries()) {
    const title = plainText(heading[1]).toLowerCase().replace(/[!?]/g, "").trim();
    if (!/frequently asked questions|\bfaqs?\b|common questions/.test(title)) continue;
    const start = (heading.index ?? 0) + heading[0].length;
    const end = headings[index + 1]?.index ?? html.length;
    result.push(...answerPairsInSection(html.slice(start, end)));
  }
  return result.slice(0, 12);
}

/** Prefix the existing first answer after each question heading without changing its meaning. */
export function labelQuestionHeadingAnswers(html: string): string {
  const pattern = /(<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>\s*)(<p\b([^>]*)>)([\s\S]*?)(<\/p>)/gi;
  return html.replace(pattern, (full, heading: string, headingText: string, paragraphOpen: string, _attrs: string, body: string, paragraphClose: string) => {
    if (!plainText(headingText).endsWith("?")) return full;
    const answer = plainText(body);
    if (!answer || /^short answer\s*:/i.test(answer)) return full;
    return `${heading}${paragraphOpen}<strong>Short answer:</strong> ${body}${paragraphClose}`;
  });
}

/** Return ordered steps only when the article visibly presents itself as a how-to. */
export function extractHowToSteps(html: string, title: string): string[] | null {
  const headings = [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)];
  const hasHowToIntent =
    /^how\s+to\b/i.test(title.trim()) ||
    headings.some((heading) => /\b(how to|steps to|step-by-step)\b/i.test(plainText(heading[1])));
  if (!hasHowToIntent) return null;

  for (const list of html.matchAll(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi)) {
    const steps = [...list[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((item) => plainText(item[1]))
      .filter((step) => step.length >= 12 && step.length <= 500);
    if (steps.length >= 2 && steps.length <= 15) return steps;
  }
  return null;
}

export function normalizeFaqPairs(value: unknown): BlogQuestionAnswer[] {
  if (!Array.isArray(value)) return [];
  const pairs = value.flatMap((item): BlogQuestionAnswer[] => {
    if (!item || typeof item !== "object") return [];
    const pair = item as { question?: unknown; answer?: unknown };
    if (typeof pair.question !== "string" || typeof pair.answer !== "string") return [];
    const question = pair.question.trim();
    const answer = pair.answer.trim();
    return question && answer ? [{ question, answer }] : [];
  });
  return pairs.slice(0, 12);
}
