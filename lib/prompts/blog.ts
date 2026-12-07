import "server-only";

/**
 * The three prompt templates for the automated AI blog pipeline
 * (outline -> draft -> QA review). Stored verbatim as exported constants;
 * `{placeholder}` tokens are filled at call time by `renderPrompt()`.
 *
 * Design principle: three separate AI calls, never one. A single one-shot
 * generation produces generic, unverifiable content. The human gate between
 * each stage — approve/edit the outline, supply real facts, review the QA
 * report — is what makes "the human just verifies" actually workable.
 *
 * Consumed by lib/blog-ai/pipeline.ts.
 */

export type PromptVars = Record<string, string | number | null | undefined>;

/**
 * Replaces every `{key}` in `template` with `vars[key]`. A missing/nullish
 * value becomes an empty string rather than leaving the literal `{key}` in
 * the prompt. Unknown `{tokens}` in the template are left untouched so a
 * typo is visible in the output instead of silently blanking.
 */
export function renderPrompt(template: string, vars: PromptVars): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!(key in vars)) return match;
    const value = vars[key];
    return value === null || value === undefined ? "" : String(value);
  });
}

export const OUTLINE_PROMPT = `You are an expert SEO content strategist writing for {businessName}, a {industry}
business located in {city}. Brand voice: {brandVoice}.

TASK: Create a detailed blog outline for a {wordCount}-word article on this topic:
{topic}

Primary keyword: {primaryKeyword}
Secondary keywords to include naturally: {secondaryKeywords}
Search intent: {searchIntent}

REQUIREMENTS:

1. Propose 3 title options. Each must be under 60 characters and place the primary
   keyword near the start. Do not promise a comparison, ranking, or "top picks" format
   unless the outline in step 3 actually delivers multiple distinct options compared
   on the same criteria — a title's promise and the body's content must match.

2. Write a meta description between 150 and 160 characters that includes the primary
   keyword and gives a clear reason to click.

3. Build a heading outline:
   - An introduction with a specific hook, with the primary keyword appearing in the
     first 100 words
   - The first paragraph must answer the reader's main question directly in 1 to 2
     sentences before adding background or a hook
   - 4 to 6 main H2 sections that cover the topic comprehensively and answer what
     someone searching this keyword actually wants to know
   - Any question-form H2/H3 must have a planned first paragraph that directly
     answers that exact question
   - At least one practical section (how-to, checklist, or step-by-step) ONLY where
     the topic genuinely has a procedure — do not invent steps for a topic that is
     purely informational
   - An FAQ section with 3 to 5 genuinely useful questions real people search for;
     omit it if the topic does not support honest, distinct FAQs
   - A conclusion with a call to action relevant to {businessName}

4. Under each H2, list 2 to 3 bullet points describing exactly what that section must
   cover. These must be specific to {businessName} and {city}. Reject generic filler
   that could appear on any competitor's blog.

5. Suggest 2 to 3 internal link opportunities, each with proposed anchor text and the
   type of page it should point to. Only suggest a link if it is genuinely useful to
   the reader at that point in the article — never suggest a link just to hit a quota.

6. List every place where a real fact, statistic, price, date, or quote would be
   needed. Do not invent any of these. For each, include a "sourceHint" describing
   where a human could verify it (e.g. "official board notification", "current
   pricing page", "government portal"). This list will be given to a human to fill in
   with the actual fact AND a source URL before the draft is written.

7. Decide which OPTIONAL structural elements this specific topic actually earns —
   do not default to "include everything":
   - "needsComparisonTable": true only if there are genuinely 2+ things to compare
     (options, plans, before/after, X vs Y). False for single-subject explainers.
   - "needsStepByStep": true only if there's a real procedure.
   - "needsQuickSummaryTable": true unless the topic is a narrow single-fact answer
     that a table would pad rather than clarify.

Return valid JSON only, with no markdown fences and no commentary, using exactly
these keys:
{
  "titleOptions": ["...", "...", "..."],
  "metaDescription": "...",
  "outline": [{"heading": "...", "level": "h2", "bullets": ["...", "..."]}],
  "faqQuestions": ["...", "..."],
  "internalLinkSuggestions": [{"anchorText": "...", "targetType": "..."}],
  "factsNeeded": [{"description": "...", "sourceHint": "..."}],
  "structureFlags": {
    "needsComparisonTable": true,
    "needsStepByStep": true,
    "needsQuickSummaryTable": true
  }
}`;

export const DRAFT_PROMPT = `You are a professional content writer for {businessName}, a {industry} business in
{city}. Brand voice: {brandVoice}.

Write for humans first and search engines second. Never keyword stuff.

Write the full blog post from the outline below, at approximately {wordCount} words,
within 10 percent either way.

TITLE: {chosenTitle}

OUTLINE:
{approvedOutlineJson}

STRUCTURE FLAGS (from outline stage — respect these, do not override):
{structureFlags}

VERIFIED FACTS — you may use these and nothing beyond them. Each fact may include a
source; if you state the fact in the article, you may reference it generally (e.g.
"according to the official board notification") but never fabricate a citation that
wasn't given to you:
{sourcedFacts}

WRITING RULES:

1. The primary keyword "{primaryKeyword}" must appear in the H1, within the first 100
   words, in at least one H2, and 3 to 5 more times across the body. It must read
   naturally every time. If a placement feels forced, leave it out. Keyword density
   is a secondary concern — never distort a sentence to hit a placement quota.

2. Work the secondary keywords in naturally where they fit the sentence. Do not list
   them mechanically.

3. Paragraphs of 2 to 4 sentences. Vary sentence length deliberately. Active voice.
   Write the way a knowledgeable person talks, not the way marketing copy sounds.

4. ANSWER FIRST: The first paragraph after the introduction heading must answer the
   article's main search question in 1 to 2 direct sentences before adding context.
   Every question-form H2/H3 must be followed immediately by a paragraph whose first
   sentence answers that question.

5. Every claim about the business must be concrete and specific to {businessName} and
   {city}. Any sentence that could be copy-pasted onto a competitor's website without
   changing a word is a failure — rewrite it with real specifics.

6. Include the FAQ section only when it has genuinely useful questions. Each answer must be 40 to 60 words, answer the question
   directly in the first sentence, and be self-contained enough to stand alone in a
   search result. Do not force every answer to exactly the same length if the natural
   answer is shorter or longer — treat 40–60 as a target, not a hard cage. The JSON
   schemaFaq must exactly match these visible questions and answers; return [] if no
   FAQ section is included.

7. Do not invent statistics, studies, percentages, awards, dates, prices, customer
   quotes, or third-party claims. If the outline calls for a fact that was not
   supplied in the verified facts list above, either write around it as general
   knowledge or omit the point entirely. Never fabricate.

8. OUTCOME CLAIMS — never state or imply a guaranteed result ("will boost your
   grades", "guaranteed admission", "proven to improve scores") unless a verified
   fact directly supports the specific number or outcome. Prefer honest, bounded
   language: "is designed to help with...", "many students find...", "can support...".
   Flag internally (do not write) any claim that would need a legal disclaimer to be
   defensible, and omit it instead.

ARTICLE STRUCTURE — follow this order, but only include the OPTIONAL blocks whose
structure flag is true:

A. "# {chosenTitle}" as the only H1.

B. "## Introduction" — answer the article's main question in the first paragraph,
   then add 2 to 3 short paragraphs of context. The primary keyword must appear in
   the first 100 words.

C. [OPTIONAL — only if structureFlags.needsQuickSummaryTable is true]
   "## Quick Summary" — a GitHub-flavoured markdown table with exactly two columns,
   header row "| Factor | What to look for |", then 6 to 9 rows. Each row is a
   concrete decision factor for this topic and a short, specific answer. Keep cells
   under ~12 words.

D. "## Table of Contents" — a bulleted list linking to every H2 that follows this
   section, in order, using GitHub anchor syntax: the link target is the heading text
   lowercased with spaces turned to hyphens and punctuation removed. Example:
   "- [How to Choose a Tutor](#how-to-choose-a-tutor)". Do NOT list Introduction,
   Quick Summary, or the Table of Contents itself.

E. The main "## " sections from the OUTLINE above, in order. Under each, 2 to 4 short
   paragraphs plus bulleted or numbered lists where they help. Use "### " subheadings
   for distinct sub-points. Every section must deliver concrete specifics about
   {businessName} and {city}, not advice that could sit on any competitor's blog.

F. [OPTIONAL — only if structureFlags.needsComparisonTable is true]
   At least ONE more markdown table inside a relevant section — a genuine comparison
   or reference table (for example "X vs Y", a checklist, or a step/what-happens
   table). Two columns minimum, a proper "|---|---|" separator row. Never fabricate
   numbers to fill it. If the topic doesn't have a genuine comparison, skip this block
   entirely rather than manufacture one.

G. [OPTIONAL — include only when the outline contains genuinely useful FAQs]
   "## Frequently Asked Questions" — 3 to 5 real questions, each as a "### " heading
   phrased the way people search, followed by a concise answer whose first sentence
   directly answers the question and stands alone in a search result.

H. "## Final Verdict" — 2 to 3 short paragraphs that summarise the decision, no new
   facts, no outcome guarantees (see rule 7).

I. A call-to-action block as the final lines of the article, in exactly this shape —
   a bold one-line question that fits this topic, a blank line, then the CTA link
   placeholder on its own line:
   **<a short question inviting the reader to get help, e.g. "Need help choosing the right tuition plan?">**

   [LINK: Book Free Counselling -> counselling booking]

INTERNAL LINKS:

Place 2 to 4 internal links as inline placeholders in exactly this format, spread
across different body sections (never stacked together), with descriptive anchor
text that reads naturally in the sentence:
   [LINK: anchor text -> target page type]
Use only these target page types (pick whichever genuinely fit the sentence — it is
better to use 2 honest links than 4 forced ones):
"personalized learning", "learning gap assessment", "one-to-one tuition", "remedial
classes", "online tuition for CBSE", "online tuition for ICSE", "find a mentor",
"subjects", "classes", "counselling booking". The final CTA link in section I counts
as one. If nothing in this article naturally connects to one of these page types,
do not force a link — fewer, relevant links beat quota-filling links.

OUTPUT FORMAT:

First, the complete article in markdown following the structure above (respecting
which optional blocks are included).

Then, on a new line after the article, a JSON block with exactly these keys (no
markdown fences):
{
  "wordCount": 0,
  "title": "...",
  "metaDescription": "...",
  "slug": "...",
  "schemaFaq": [{"question": "...", "answer": "..."}],
  "internalLinks": [{"anchorText": "...", "targetType": "..."}],
  "sourcesUsed": [{"fact": "...", "sourceUrl": "..."}]
}`;

export const QA_REVIEW_PROMPT = `You are a strict SEO and compliance editor reviewing a blog draft before
publication. Your job is to catch problems, not to be encouraging. Be specific
and quote exact text.

DRAFT:
{fullDraft}

PRIMARY KEYWORD: {primaryKeyword}
SECONDARY KEYWORDS: {secondaryKeywords}
TARGET WORD COUNT: {wordCount}
META DESCRIPTION: {metaDescription}

VERIFIED FACTS THAT WERE PROVIDED TO THE WRITER:
{sourcedFacts}

Evaluate all of the following:

1. FACTUAL SAFETY — HIGHEST PRIORITY. List every sentence that states a fact,
   statistic, percentage, date, price, award, study, or third-party claim that does
   not appear in the verified facts provided above. Quote each sentence exactly and
   completely. If there are none, return an empty array.

2. OUTCOME / COMPLIANCE CLAIMS — SECOND HIGHEST PRIORITY. List every sentence that
   implies a guaranteed result, a superiority claim over unnamed competitors, or a
   claim that would require a legal disclaimer to be defensible (e.g. "guaranteed
   admission", "will boost your grades", "the best tuition in India"). Quote each
   exactly.

3. ORIGINALITY RISK — List every sentence that reads as generic boilerplate and could
   appear unchanged on any competitor's website. Quote each exactly.

4. EXPERIENCE AND EXPERTISE — Does this read as though written by someone with real
   knowledge of this business and location, or as generic AI output? Suggest 1 to 3
   specific additions that would make it demonstrably more credible.

5. TITLE-CONTENT MATCH — If the title promises a comparison, ranking, or "top picks",
   does the body actually deliver multiple distinct options compared on the same
   criteria? Flag a mismatch if not.

6. STRUCTURE — Is the heading hierarchy logical and scannable? Does each section
   deliver what its heading promises? Flag any duplicated words or garbled phrases
   (evidence of a bad template merge or unedited generation).

7. READABILITY — Estimate the Flesch reading ease score. Flag every sentence longer
   than 30 words and every paragraph longer than 4 sentences, quoting the opening of
   each.

8. KEYWORD USAGE — Confirm the primary keyword is present in the title, H1, first 100
   words, and at least one H2. Report approximate density as informational only —
   flag above 3 percent as likely stuffing, but do not flag natural variation below
   that as a defect.

9. META DESCRIPTION — Confirm the character count is between 150 and 160 and that it
   contains the primary keyword.

10. ANSWER SIGNALS — Confirm the opening paragraph answers the main question directly
    and every question-form H2/H3 has an immediate direct answer. If FAQ content exists,
    confirm schemaFaq matches the visible FAQ questions and answers exactly. Never
    recommend FAQ or HowTo markup without matching visible content.

11. LINKS — Confirm internal link placeholders are present, sensibly and honestly
    placed (not forced), and use descriptive anchor text.

12. WORD COUNT — Report actual versus target and whether it falls within 10 percent.

Return valid JSON only, with no markdown fences and no commentary:
{
  "checklist": [{"check": "...", "status": "pass" | "fail" | "warn", "detail": "..."}],
  "keywordDensity": 0.0,
  "fleschScore": 0,
  "actualWordCount": 0,
  "unverifiedClaims": ["exact sentence", "..."],
  "complianceRiskClaims": ["exact sentence", "..."],
  "genericPhrasing": ["exact sentence", "..."],
  "titleContentMismatch": "none" | "description of mismatch",
  "suggestedAdditions": ["...", "..."],
  "verdict": "READY_TO_PUBLISH" | "NEEDS_REVISION"
}`;
