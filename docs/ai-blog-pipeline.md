# Automated AI Blog Pipeline

Admin feature at **`/admin/blog/ai`**. Generates SEO blog posts through a
three-AI-call pipeline with a human gate at every stage, then graduates an
approved draft into a real published `BlogPost`.

Core principle: **three separate AI calls, never one.** A single one-shot
generation produces generic, unverifiable content. The
outline → draft → QA chain, with a human checkpoint between each, is what makes
"the human just verifies" workable.

- Prompts: [`lib/prompts/blog.ts`](../lib/prompts/blog.ts)
- Orchestration: [`lib/blog-ai/pipeline.ts`](../lib/blog-ai/pipeline.ts)
- LLM client: [`lib/blog-ai/client.ts`](../lib/blog-ai/client.ts)
- Markdown → HTML + links: [`lib/blog-ai/markdown.ts`](../lib/blog-ai/markdown.ts), [`lib/blog-ai/internalLinks.ts`](../lib/blog-ai/internalLinks.ts)
- Data model: `AiBlogDraft` in [`prisma/schema.prisma`](../prisma/schema.prisma)

---

## 1. The pipeline, step by step

| # | Stage | Trigger | Route | AI call |
|---|---|---|---|---|
| 1 | **Setup** | User enters topic, primary keyword, secondary keywords, target word count, search intent. Business context prefilled, editable per-draft. | — | — |
| 2 | **Outline** | Submit setup form. | `POST /api/admin/blog/ai/generate-outline` (or `/[id]/generate-outline` for a queued row) | **Call 1 — OUTLINE_PROMPT.** Creates `AiBlogDraft` at `OUTLINE_READY`. |
| 3 | **Outline review + facts** | Human edits titles / meta / heading tree, and **pastes real facts** into the Sourced Facts box. Anything not supplied here is written around or omitted — never invented. | — | — |
| 4 | **Draft** | "Approve outline & write draft". | `POST /api/admin/blog/ai/generate-draft` | **Call 2 — DRAFT_PROMPT.** Parses the markdown body + trailing JSON block. Sets `NEEDS_REVIEW`. |
| 5 | **QA review** | Chained automatically after step 4 (also runnable standalone). | `POST /api/admin/blog/ai/qa-review` | **Call 3 — QA_REVIEW_PROMPT.** Stores `qaReport`. |
| 6 | **Draft review** | Two-pane screen: rendered draft (flagged sentences highlighted inline) + QA report. Human edits markdown, re-runs QA, regenerates a stage, or rejects. | `POST …/regenerate` (`stage: outline\|draft` + optional `feedback`), `POST …/reject` | Re-runs a single stage with the feedback appended to the prompt. |
| 7 | **Cover image** (optional) | "Generate" (AI) or "Upload" in the review pane. | `POST /api/admin/blog/ai/[id]/cover-image` (`{prompt?}` generate / `{url}` set) | OpenAI-compatible `/images/generations`; stored in Vercel Blob. |
| 8 | **Publish** | "Approve & publish". | `POST /api/admin/blog/ai/approve` | Resolves `[LINK: …]` placeholders → real URLs, converts markdown → sanitized HTML, creates/updates `BlogPost` (`PUBLISHED`), revalidates `/blog` + `/blog/[slug]` + `/sitemap.xml`, pings IndexNow. |

Statuses: `QUEUED → GENERATING → GENERATION_FAILED` (bulk queue) · `OUTLINE_READY → NEEDS_REVIEW → PUBLISHED` · `REJECTED`.

---

## 2. The three prompts (verbatim)

> **The prompts below are from the first cut. They were revised on 2026-09-09
> (see §12). The live source of truth is always
> [`lib/prompts/blog.ts`](../lib/prompts/blog.ts).**

All three are exported constants in `lib/prompts/blog.ts`. `{tokens}` are
filled at call time by `renderPrompt()`. Every call is prefixed with the
system message:

> `You are a meticulous assistant. Follow the instructions exactly and return only what is asked for.`

and (in `client.ts`) `detailed thinking off` / `/no_think` to suppress
reasoning-model chain-of-thought.

### Call 1 — OUTLINE_PROMPT

```
You are an expert SEO content strategist writing for {businessName}, a {industry}
business located in {city}. Brand voice: {brandVoice}.

TASK: Create a detailed blog outline for a {wordCount}-word article on this topic:
{topic}

Primary keyword: {primaryKeyword}
Secondary keywords to include naturally: {secondaryKeywords}
Search intent: {searchIntent}

REQUIREMENTS:

1. Propose 3 title options. Each must be under 60 characters and place the primary
   keyword near the start.

2. Write a meta description between 150 and 160 characters that includes the primary
   keyword and gives a clear reason to click.

3. Build a heading outline:
   - An introduction with a specific hook, with the primary keyword appearing in the
     first 100 words
   - 4 to 6 main H2 sections that cover the topic comprehensively and answer what
     someone searching this keyword actually wants to know
   - At least one practical section (how-to, checklist, or step-by-step) where the
     topic allows it
   - An FAQ section with 3 to 5 questions real people search for on this topic
   - A conclusion with a call to action relevant to {businessName}

4. Under each H2, list 2 to 3 bullet points describing exactly what that section must
   cover. These must be specific to {businessName} and {city}. Reject generic filler
   that could appear on any competitor's blog.

5. Suggest 2 to 3 internal link opportunities, each with proposed anchor text and the
   type of page it should point to.

6. List every place where a real fact, statistic, price, date, or quote would be
   needed. Do not invent any of these. This list will be given to a human to fill in
   before the draft is written.

Return valid JSON only, with no markdown fences and no commentary, using exactly
these keys:
{
  "titleOptions": ["...", "...", "..."],
  "metaDescription": "...",
  "outline": [{"heading": "...", "level": "h2", "bullets": ["...", "..."]}],
  "faqQuestions": ["...", "..."],
  "internalLinkSuggestions": [{"anchorText": "...", "targetType": "..."}],
  "factsNeeded": ["...", "..."]
}
```

### Call 2 — DRAFT_PROMPT

```
You are a professional content writer for {businessName}, a {industry} business in
{city}. Brand voice: {brandVoice}.

Write for humans first and search engines second. Never keyword stuff.

Write the full blog post from the outline below, at approximately {wordCount} words,
within 10 percent either way.

TITLE: {chosenTitle}

OUTLINE:
{approvedOutlineJson}

VERIFIED FACTS — you may use these and nothing beyond them:
{sourcedFacts}

WRITING RULES:

1. The primary keyword "{primaryKeyword}" must appear in the H1, within the first 100
   words, in at least one H2, and 3 to 5 more times across the body. It must read
   naturally every time. If a placement feels forced, leave it out.

2. Work the secondary keywords in naturally where they fit the sentence. Do not list
   them mechanically.

3. Paragraphs of 2 to 4 sentences. Vary sentence length deliberately. Active voice.
   Write the way a knowledgeable person talks, not the way marketing copy sounds.

4. Every claim about the business must be concrete and specific to {businessName} and
   {city}. Any sentence that could be copy-pasted onto a competitor's website without
   changing a word is a failure — rewrite it with real specifics.

5. Include the FAQ section. Each answer must be 40 to 60 words, answer the question
   directly in the first sentence, and be self-contained enough to stand alone in a
   search result.

6. Do not invent statistics, studies, percentages, awards, dates, prices, customer
   quotes, or third-party claims. If the outline calls for a fact that was not
   supplied in the verified facts list above, either write around it as general
   knowledge or omit the point entirely. Never fabricate.

ARTICLE STRUCTURE — follow this order exactly:

A. "# {chosenTitle}" as the only H1.

B. "## Introduction" — 3 to 4 short paragraphs. Set up the reader's problem, say why
   it matters, and end the section with one sentence stating what this guide covers.
   The primary keyword must appear in the first 100 words.

C. "## Quick Summary" — a GitHub-flavoured markdown table with exactly two columns,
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

F. At least ONE more markdown table inside a relevant section — a genuine comparison
   or reference table (for example "X vs Y", a checklist, or a step/what-happens
   table). Two columns minimum, a proper "|---|---|" separator row. Never fabricate
   numbers to fill it.

G. "## Frequently Asked Questions" — 4 to 6 real questions, each as a "### " heading
   phrased the way people search, followed by a 40 to 60 word answer that answers the
   question in its first sentence and stands alone in a search result.

H. "## Final Verdict" — 2 to 3 short paragraphs that summarise the decision, no new
   facts.

I. A call-to-action block as the final lines of the article, in exactly this shape —
   a bold one-line question that fits this topic, a blank line, then the CTA link
   placeholder on its own line:
   **<a short question inviting the reader to get help, e.g. "Need help choosing the right tuition plan?">**

   [LINK: Book Free Counselling -> counselling booking]

INTERNAL LINKS:

Place 3 to 4 internal links as inline placeholders in exactly this format, spread
across different body sections (never stacked together), with descriptive anchor
text that reads naturally in the sentence:
   [LINK: anchor text -> target page type]
Use only these target page types (pick whichever fit the sentence): "personalized
learning", "learning gap assessment", "one-to-one tuition", "remedial classes",
"online tuition for CBSE", "online tuition for ICSE", "find a mentor", "subjects",
"classes", "counselling booking". The final CTA link in section I counts as one.

OUTPUT FORMAT:

First, the complete article in markdown following sections A–I above.

Then, on a new line after the article, a JSON block with exactly these keys (no
markdown fences):
{
  "wordCount": 0,
  "title": "...",
  "metaDescription": "...",
  "slug": "...",
  "schemaFaq": [{"question": "...", "answer": "..."}],
  "internalLinks": [{"anchorText": "...", "targetType": "..."}]
}
```

### Call 3 — QA_REVIEW_PROMPT

```
You are a strict SEO editor reviewing a blog draft before publication. Your job is to
catch problems, not to be encouraging. Be specific and quote exact text.

DRAFT:
{fullDraft}

PRIMARY KEYWORD: {primaryKeyword}
SECONDARY KEYWORDS: {secondaryKeywords}
TARGET WORD COUNT: {wordCount}
META DESCRIPTION: {metaDescription}

VERIFIED FACTS THAT WERE PROVIDED TO THE WRITER:
{sourcedFacts}

Evaluate all of the following:

1. KEYWORD USAGE — Is the primary keyword present in the title, the H1, the first 100
   words, and at least one H2? Calculate approximate keyword density. Flag anything
   above 2 percent as stuffing and anything below 0.3 percent as under-optimized.

2. READABILITY — Estimate the Flesch reading ease score. Flag every sentence longer
   than 30 words and every paragraph longer than 4 sentences, quoting the opening of
   each.

3. STRUCTURE — Is the heading hierarchy logical and scannable? Is there a clear
   introduction, body, and conclusion? Does each section deliver what its heading
   promises?

4. FACTUAL SAFETY — This is the highest priority check. List every sentence that
   states a fact, statistic, percentage, date, price, award, study, or third-party
   claim that does not appear in the verified facts provided above. Quote each
   sentence exactly and completely. If there are none, return an empty array.

5. ORIGINALITY RISK — List every sentence that reads as generic boilerplate and could
   appear unchanged on any competitor's website. Quote each exactly.

6. EXPERIENCE AND EXPERTISE — Does this read as though written by someone with real
   knowledge of this business and location, or as generic AI output? Suggest 1 to 3
   specific additions that would make it demonstrably more credible.

7. META DESCRIPTION — Confirm the character count is between 150 and 160 and that it
   contains the primary keyword.

8. LINKS — Confirm internal link placeholders are present, sensibly placed, and use
   descriptive anchor text.

9. WORD COUNT — Report actual versus target and whether it falls within 10 percent.

Return valid JSON only, with no markdown fences and no commentary:
{
  "checklist": [{"check": "...", "status": "pass" | "fail" | "warn", "detail": "..."}],
  "keywordDensity": 0.0,
  "fleschScore": 0,
  "actualWordCount": 0,
  "unverifiedClaims": ["exact sentence", "..."],
  "genericPhrasing": ["exact sentence", "..."],
  "suggestedAdditions": ["...", "..."],
  "verdict": "READY_TO_PUBLISH" | "NEEDS_REVISION"
}
```

### Placeholder tokens

| Token | Source |
|---|---|
| `{businessName}` `{industry}` `{city}` `{brandVoice}` | `lib/blog-ai/businessProfile.ts` (`DEFAULT_BUSINESS_PROFILE`), overridable per-draft via `AiBlogDraft.businessContext` |
| `{topic}` `{primaryKeyword}` `{secondaryKeywords}` `{wordCount}` `{searchIntent}` | Setup form → `AiBlogDraft` |
| `{chosenTitle}` `{approvedOutlineJson}` | Outline-review screen |
| `{sourcedFacts}` | Sourced Facts box (or `(none supplied — do not invent…)`) |
| `{fullDraft}` `{metaDescription}` | Stage-2 output |

On a **regenerate**, the reviewer's feedback is appended verbatim:

> `ADDITIONAL INSTRUCTION FROM THE EDITOR (apply this, it overrides anything above that conflicts): <feedback>`

---

## 3. Writing style — what the pipeline enforces

**Voice.** Warm, plain-spoken, encouraging — "a knowledgeable person talking",
never marketing copy. Active voice. Sentence length varied deliberately.
Paragraphs of 2–4 sentences. Default brand voice string:

> warm, plain-spoken, and encouraging — a knowledgeable teacher talking to a parent, never salesy or hype-y

**Fixed article skeleton** (DRAFT_PROMPT sections A–I):

1. `# Title` — single H1
2. `## Introduction` — 3–4 short paras, ends with "what this guide covers", primary keyword in first 100 words
3. `## Quick Summary` — 2-column table (`Factor` / `What to look for`), 6–9 rows, cells < ~12 words
4. `## Table of Contents` — bulleted `[Section](#section)` anchor links to each following H2
5. Main `## H2` sections from the approved outline — 2–4 paras + lists, `### ` sub-points, concrete specifics
6. **≥1 comparison/reference table** inside a body section (X vs Y, checklist, step table)
7. `## Frequently Asked Questions` — 4–6 `### Question?` headings, 40–60-word answers, answer in first sentence
8. `## Final Verdict` — 2–3 para summary, no new facts
9. **CTA block** — bold question line + `[LINK: Book Free Counselling -> counselling booking]` on its own line, as the final lines

**Keyword rules.** Primary keyword in: H1, first 100 words, ≥1 H2, then 3–5
more times across the body — natural every time, skipped if forced. Secondary
keywords worked in where they fit, never listed mechanically. QA flags density
> 2% (stuffing) or < 0.3% (under-optimised).

**Specificity gate.** "Any sentence that could be copy-pasted onto a
competitor's website without changing a word is a failure." QA's *Originality
Risk* check lists every such sentence verbatim.

**Fact safety (highest-priority check).** The writer may use **only** the
human-supplied Sourced Facts. No invented statistics, studies, percentages,
awards, dates, prices, customer quotes, or third-party claims. Missing facts
are written around as general knowledge or omitted. QA's *Factual Safety*
check quotes every unverified factual sentence; those are highlighted red in
the review pane.

**Tables.** Rendered by a hand-rolled GFM parser in both
`lib/blog-ai/markdown.ts` (publish) and
`components/admin/blog-ai/renderMarkdown.ts` (preview). Accepts `|---|---|`
separators, single-dash/`:` variants, and header-only tables with no
separator row.

**Internal links.** Emitted as `[LINK: anchor text -> target page type]`
placeholders, 3–4 per article, spread across sections. Target types are
restricted to a fixed vocabulary that maps to real routes in
`lib/blog-ai/internalLinks.ts`:

| Model says (`target page type`) | Resolved URL |
|---|---|
| cbse | `/online-tuition/cbse` |
| icse | `/online-tuition/icse` |
| state board | `/online-tuition/state-board` |
| counselling booking / book … / contact / enquiry / demo | `/book-counselling` |
| learning gap assessment / diagnostic / evaluation | `/learning-gap-assessment` |
| remedial | `/remedial-classes` |
| personalized learning / individual learning / tailored | `/personalized-learning` |
| one-to-one / 1:1 / private tuition | `/one-to-one-tuition` |
| become a mentor / hiring | `/become-a-mentor` |
| mentor / tutor / teacher | `/mentors` |
| how it works / method / process | `/one-to-one-tuition#how-it-works` |
| pricing / price / fee / plan | `/one-to-one-tuition` |
| online tuition / online class | `/online-tuition` |
| learn / library / concept / study guide | `/learn` |
| subject | `/subjects` |
| class / grade | `/classes` |
| skill | `/skills` |
| faq | `/faq` |
| about / team | `/about` |
| blog / article | `/blog` |
| home / landing | `/` |
| *(no match)* | `/one-to-one-tuition` |

Placeholders stay unresolved through the review stage (shown tinted in the
preview); they're rewritten to real markdown links in
`POST …/approve` via `resolveInternalLinks()`, and the resulting
`{anchorText, targetUrl}[]` is stored on the draft and editable.

---

## 4. LLM call mechanics — `lib/blog-ai/client.ts`

| Setting | Value |
|---|---|
| Endpoint | `${BLOG_AI_BASE_URL || https://integrate.api.nvidia.com/v1}/chat/completions` (any OpenAI-compatible) |
| Auth | `Bearer ${BLOG_AI_API_KEY || NVIDIA_API_KEY}` |
| Model | `${BLOG_AI_MODEL || "nvidia/nemotron-3-super-120b-a12b"}` |
| Timeout | 120 s per attempt (`AbortController`) |
| Retries | up to 3, exponential backoff 1s → 2s → 4s (+ jitter), on network errors / 429 / 5xx |
| Sampling | `top_p 0.95`; per stage: **outline** `temp 0.6` / `max_tokens 3000`, **draft** `temp 0.5` / `8000`, **QA** `temp 0.2` / `4000` |
| Anti-reasoning | system prompt prefixed with `detailed thinking off\n/no_think`; response `content` run through `stripReasoning()` (removes `<think>…</think>`, unclosed think blocks, "thinking process" preambles); `reasoning_content` ignored |
| Token accounting | `usage.total_tokens` per call accumulated into `AiBlogDraft.tokensUsed` |
| JSON parsing | `parseAiJson()` — try raw, then strip ``` fences, then slice to the outermost `{…}`/`[…]`; throws with a snippet if all fail |
| 4xx (non-429) | surfaced immediately, not retried (e.g. `410 Gone` = model EOL, `404` = model not provisioned) |

Each stage's parsed output is shape-validated with Zod
([`lib/validation/blog-ai.ts`](../lib/validation/blog-ai.ts)); a parse/shape
failure returns `code: "invalid_shape"` to the UI.

---

## 5. Post-processing on publish — `POST …/approve`

1. Manual edits from the review screen override the stored AI markdown; if the
   text changed, `authorType` flips `AI → HUMAN_EDITED`.
2. `resolveInternalLinks()` — `[LINK: …]` → `[anchor](url)`; explicit overrides
   from the internal-links editor win.
3. `extractLeadingH1()` strips the `# Title` line (the public page renders the
   title as its own `<h1>`).
4. `markdownToBlogHtml()` — hand-rolled markdown → HTML (headings folded to
   h2–h4, GFM tables, lists, blockquotes, code, inline formatting), then
   `sanitizeBlogHtml()` (allowlist sanitizer), then `addHeadingIds()` injects
   `id="slug"` on every h2/h3/h4 so the Table of Contents anchors work.
5. `excerptFromMarkdown()` → `BlogPost.excerpt` (falls back to meta description).
6. Creates or updates `BlogPost` (`status PUBLISHED`, `publishedAt`, `authorId`,
   `coverImageUrl`, `faqSchema`, `seoTitle`, `seoDescription`), links it to the
   draft (`AiBlogDraft.blogPostId`), draft → `PUBLISHED`.
7. `revalidatePath("/blog")`, `revalidatePath("/blog/[slug]", "page")`,
   `revalidatePath("/sitemap.xml")` — the public pages use ISR
   (`revalidate = 60`); this makes the post appear immediately.
8. IndexNow ping to `api.indexnow.org` (`keyLocation` → `/indexnow-key.txt`).
   Best-effort — a failure is logged, never blocks the publish.
9. `TODO` marker in `lib/blog-ai/publish.ts` for Google Search Console
   Indexing API submission (not implemented — no GSC credentials configured).

**Public rendering** ([`app/(marketing)/blog/[slug]/page.tsx`](<../app/(marketing)/blog/[slug]/page.tsx>)):
`<title>` + meta description, canonical, OG + Twitter tags, JSON-LD
`BlogPosting`, and JSON-LD `FAQPage` built from `faqSchema` when non-empty.
Cover renders via `next/image` (`*.public.blob.vercel-storage.com` is
allowlisted). The dynamic sitemap ([`app/sitemap.ts`](../app/sitemap.ts))
already lists every `PUBLISHED` `BlogPost` with `lastModified = updatedAt`.

---

## 6. QA report (stage-3 output stored on `AiBlogDraft.qaReport`)

```jsonc
{
  "checklist": [{ "check": "...", "status": "pass|fail|warn", "detail": "..." }],
  "keywordDensity": 0.0,        // % — >2 stuffing, <0.3 under-optimised
  "fleschScore": 0,             // estimated Flesch reading ease
  "actualWordCount": 0,
  "unverifiedClaims": ["exact sentence", "..."],   // highlighted red in the left pane
  "genericPhrasing": ["exact sentence", "..."],    // highlighted amber
  "suggestedAdditions": ["...", "..."],            // credibility boosters
  "verdict": "READY_TO_PUBLISH" | "NEEDS_REVISION" // large badge in the right pane
}
```

The review pane substring-matches each `unverifiedClaims` / `genericPhrasing`
sentence against the rendered HTML and wraps it in a coloured `<mark>`;
clicking an item in the QA panel scrolls to and flashes it in the draft.
"Re-run QA" persists the current manual edits first, then reviews the stored
draft so the report matches what the reviewer sees.

---

## 7. Data model — `AiBlogDraft`

| Field | Notes |
|---|---|
| `topic`, `primaryKeyword`, `secondaryKeywords[]`, `targetWordCount`, `searchIntent` | setup inputs |
| `businessContext` | per-draft override of the site business profile |
| `outline` (JSON) | stage-1 output: `titleOptions`, `metaDescription`, `outline[]`, `faqQuestions`, `internalLinkSuggestions`, `factsNeeded` |
| `sourcedFacts[]` | human-supplied real data |
| `title`, `slug`, `content` (markdown), `metaDescription`, `actualWordCount` | stage-2 output |
| `faqSchema` (JSON) | `{question, answer}[]` → FAQPage schema on publish |
| `internalLinks` (JSON) | `{anchorText, targetUrl}[]` — filled on approve |
| `qaReport` (JSON) | stage-3 output |
| `coverImageUrl`, `coverImagePrompt` | AI-generated or uploaded hero image (Vercel Blob) |
| `status` | `QUEUED · GENERATING · GENERATION_FAILED · DRAFT · OUTLINE_READY · NEEDS_REVIEW · PUBLISHED · REJECTED` |
| `generationError` | last failure message, for the bulk queue UI |
| `authorType` | `AI` / `HUMAN_EDITED` |
| `authorId` | the user who generated / approved |
| `tokensUsed` | cumulative across all three stages |
| `blogPostId` | the graduated `BlogPost` (set on approve) |
| `rejectionReason`, timestamps (`createdAt` / `updatedAt` / `publishedAt`) | |

Index: `@@index([status, updatedAt])`. `BlogPost` gained one nullable column,
`faqSchema Json?`, consumed only by the AI pipeline.

---

## 8. Bulk topic queue

- **Bulk-add** panel on the list page: paste one topic per line, columns
  separated by tab or `|` — `topic | primary keyword | secondary, keywords | word count | intent`. First two columns required, `#` and blank lines ignored, max 50 rows.
- `POST /api/admin/blog/ai/bulk` creates rows at `QUEUED` (no AI call) via
  `createManyAndReturn` (single INSERT — Neon's pooled endpoint trips
  `$transaction`'s 5s timeout).
- Per-row **Generate** button, or **"Generate all queued (N)"** which loops
  `POST …/[id]/generate-outline` sequentially with live progress; stops on the
  hourly rate limit.

---

## 9. Cover images

- **Generate** — `lib/blog-ai/image.ts` calls an OpenAI-compatible
  `POST {BLOG_IMAGE_BASE_URL}/images/generations` (`b64_json` or `url`
  response), 90 s timeout. Prompt auto-written from title + primary keyword +
  business context by `buildCoverPrompt()` ("editorial flat-vector, no text,
  green accent, 3:2"), editable in the panel.
- **Upload** — file → `POST /api/admin/blog/upload` (PNG/JPEG/WebP, 5 MB) →
  URL saved on the draft.
- Both store to Vercel Blob under `blog/ai/…`; regenerating deletes the old
  blob if we own it. Copied to `BlogPost.coverImageUrl` on approve.
- Rate limit: 30 generations/hour/user. Skipped gracefully if unconfigured.

---

## 10. Environment variables

| Var | Purpose |
|---|---|
| `NVIDIA_API_KEY` | fallback text-LLM key (NVIDIA NIM) |
| `BLOG_AI_BASE_URL` | OpenAI-compatible base URL for text generation (e.g. Groq `https://api.groq.com/openai/v1`). Unset → NVIDIA NIM |
| `BLOG_AI_API_KEY` | key for `BLOG_AI_BASE_URL`. Unset → `NVIDIA_API_KEY` |
| `BLOG_AI_MODEL` | model id. Default `nvidia/nemotron-3-super-120b-a12b`. **Providers retire models — a `410`/`404` means pick a current id** |
| `BLOG_IMAGE_BASE_URL` / `BLOG_IMAGE_API_KEY` / `BLOG_IMAGE_MODEL` / `BLOG_IMAGE_SIZE` | cover-image provider (OpenAI `gpt-image-1`, Google `imagen-3.0-generate-002`, …). Optional |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob — cover-image storage & manual uploads |
| `INDEXNOW_KEY` | 8–128 hex chars; served at `/indexnow-key.txt`. Optional — ping skipped if unset |

List a provider's usable models:
`curl -s -H "Authorization: Bearer $KEY" $BASE_URL/models | grep -o '"id":"[^"]*"'`

---

## 11. API routes (all under `/api/admin/blog/ai`, all require `cms.update`; `list`/`[id]` GET require `cms.read`; `approve` requires `cms.publish`)

| Method + path | Purpose |
|---|---|
| `POST /generate-outline` | stage 1 — create draft from setup form |
| `POST /generate-draft` | stage 2 + chained stage 3 |
| `POST /qa-review` | stage 3 standalone (persists manual edits first) |
| `POST /regenerate` | re-run `outline` or `draft` with feedback |
| `POST /approve` | graduate to `BlogPost`, revalidate, IndexNow |
| `POST /reject` | set `REJECTED` |
| `GET /list` | paginated, `?status=` filter, newest first |
| `GET /[id]` · `DELETE /[id]` | full detail / delete draft (published `BlogPost` kept) |
| `POST /bulk` | queue many topics |
| `POST /[id]/generate-outline` | run stage 1 for a queued row |
| `POST /[id]/cover-image` (`{prompt?}` \| `{url}`) · `DELETE` | cover image |
| `GET /indexnow-key.txt` (site root) | IndexNow key file |

---

## 12. Fix Pack — 2026-09-09

Quality/compliance revision. Deltas from §1–11 above:

**Author (E-E-A-T).** AI-assisted posts now byline to a named author,
`BLOG_AUTHOR` in [`lib/content/blogAuthor.ts`](../lib/content/blogAuthor.ts)
("Aditya", Content Lead) — on-page byline + `Person` JSON-LD with `jobTitle`
and `description`. Manually authored posts keep their real `User` author. The
public page branches on the `BlogPost.aiDraft` relation.

**Fact sourcing.** `sourcedFacts` is now `{ fact, sourceUrl? }[]` (legacy
`string[]` rows auto-coerce — see [`lib/blog-ai/facts.ts`](../lib/blog-ai/facts.ts)).
The outline's `factsNeeded` is now `{ description, sourceHint }[]`. The outline
review screen has a source-URL field per fact. On publish, facts that carry a
URL render as a **"## Sources"** list appended to the article
(`sourcesMarkdownBlock`). `AiBlogDraft.sourcesUsed` stores what the writer
actually cited.

**Conditional structure.** The outline returns
`structureFlags: { needsQuickSummaryTable, needsComparisonTable, needsStepByStep }`.
The draft prompt only emits the Quick Summary / comparison-table / step-by-step
blocks whose flag is true. The outline review screen exposes them as
checkboxes.

**Internal links — no fallback.** `resolveTargetType` returns `null` when the
model's target type matches nothing in the vocabulary; `resolveInternalLinks`
strips that placeholder to plain text (and reports it in `dropped`) rather
than pointing it at `/one-to-one-tuition`. Draft prompt asks for 2–4 honest
links, not 3–4.

**Keyword density de-weighted.** Draft prompt: "density is a secondary
concern". QA prompt: density is informational, only `>3%` is flagged. QA panel
colours density green unless `>3%`.

**QA additions.** `QA_REVIEW_PROMPT` reordered — Factual Safety #1,
Outcome/Compliance #2. New draft rule 7 bans guaranteed-outcome and
superiority claims. QA report gains `complianceRiskClaims: string[]` (flagged
red inline + in the panel, same as unverified claims) and
`titleContentMismatch: string` (shown as a banner when not `"none"`). FAQ
answer length is now a target, not a cage.

**Cross-model QA.** `runQaReview` routes through `endpoint: "qa"` — set
`BLOG_QA_BASE_URL` / `BLOG_QA_API_KEY` / `BLOG_QA_MODEL` to review on a
different model/provider than the writer. Falls back to `BLOG_AI_*`.

**Near-duplicate guard.** [`lib/blog-ai/similarity.ts`](../lib/blog-ai/similarity.ts) —
token-set (Jaccard) + primary-keyword-collision check, no embeddings.
`POST /generate-outline` returns `similarPosts[]` (shown in the wizard);
`POST /bulk` returns `duplicateWarnings[]` (shown in the bulk panel). Advisory
only — nothing is blocked.

**Freshness.** `AiBlogDraft.reviewDueAt` is stamped `publishedAt + ~6 months`
on publish when the body contains prices/dates/"current" language
([`lib/blog-ai/freshness.ts`](../lib/blog-ai/freshness.ts)). New list filter
`?freshness=due` ("Needs freshness check" tab) + a "review due" chip on rows.

**Migration:** `20260909100000_ai_blog_sources_freshness` (adds
`AiBlogDraft.sourcesUsed`, `AiBlogDraft.reviewDueAt`). Applied.

---

## 13. Daily auto-generation — 2026-09-09

Unattended outline → draft → QA for topics a human pre-approved. **Nothing is
auto-published** — drafts land at `NEEDS_REVIEW`, a human still approves.

- **Greenlight a topic**: bulk-add with the *"Auto-generate these daily"*
  checkbox, or tick **Auto** on any `QUEUED` / `GENERATION_FAILED` row in the
  list (`PATCH /api/admin/blog/ai/[id]` → `AiBlogDraft.autoApproved`).
- **The run** ([`lib/blog-ai/autoGenerate.ts`](../lib/blog-ai/autoGenerate.ts)):
  picks the oldest `QUEUED` + `autoApproved` row, claims it (`GENERATING`),
  runs `generateOutline` → stores it → `generateDraft` (no human facts — the
  prompt writes around or omits anything unverified) → chained QA → leaves it
  at `NEEDS_REVIEW`. Outline failure → `GENERATION_FAILED`; draft failure →
  `OUTLINE_READY` (+ `generationError`) so a human can add facts and finish it.
  Audit log `AI_BLOG_AUTO_GENERATED` per draft.
- **Schedule**: [`vercel.json`](../vercel.json) cron hits
  `GET /api/admin/blog/ai/cron?count=1` at `30 1 * * *` UTC (= 07:00 IST).
  Auth: `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends it
  automatically once `CRON_SECRET` is set) — or a signed-in `cms.update` user
  via the **"Run auto-gen now"** button. `count` clamps 1–5.
- **Digest**: if `BLOG_AI_DIGEST_EMAIL` is set, an email with links to the new
  `NEEDS_REVIEW` drafts is sent after each run (best-effort, via Resend).
- **Plan note**: a full pipeline is two long LLM calls — the cron function
  needs a 300s max duration (Vercel Pro). The "Run now" button works on any
  plan (the browser waits).

**Migration:** `20260909140000_ai_blog_auto_approved` (`AiBlogDraft.autoApproved`). Applied.
**Env:** `CRON_SECRET` (required for the scheduled run), `BLOG_AI_DIGEST_EMAIL` (optional).
