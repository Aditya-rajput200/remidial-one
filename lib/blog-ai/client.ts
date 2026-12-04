import "server-only";

/**
 * Dedicated LLM client for the automated AI blog pipeline. Kept separate from
 * lib/ai/provider.ts (the assessment engine) and lib/ai/nvidia.ts (class
 * notes) on purpose — long-form blog generation needs a bigger model, a much
 * longer timeout, real retry/backoff, and per-call token accounting, none of
 * which those callers want. Same NVIDIA NIM OpenAI-compatible endpoint.
 *
 * Requirements implemented here (per the feature spec):
 *  - API key read from an env var, never hardcoded
 *  - 120s request timeout
 *  - up to 2 retries with exponential backoff on network errors, 429s, 5xx
 *  - callers get specific error messages; nothing is swallowed silently
 *  - token usage is returned so the route can accumulate it on the draft
 *
 * Provider-agnostic via env: any OpenAI-compatible chat-completions endpoint
 * works. Defaults to NVIDIA NIM + NVIDIA_API_KEY, but set BLOG_AI_BASE_URL
 * (e.g. https://api.groq.com/openai/v1) + BLOG_AI_API_KEY to point it at
 * Groq / OpenRouter / OpenAI / Together / a local server instead — useful
 * because NVIDIA retires models and provisions only a subset per account.
 */

const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";

/**
 * Two logical endpoints: the default writing endpoint (BLOG_AI_*), and an
 * optional separate QA endpoint (BLOG_QA_*). Running the QA review on a
 * different model/provider than the one that wrote the draft is the single
 * highest-leverage quality lever after fact-sourcing — same-model self-review
 * shares blind spots. If BLOG_QA_* is unset, QA falls back to the writing
 * endpoint.
 */
export type Endpoint = "write" | "qa";

function chatCompletionsUrl(endpoint: Endpoint): string {
  const qaBase = endpoint === "qa" ? process.env.BLOG_QA_BASE_URL : undefined;
  const base = (qaBase || process.env.BLOG_AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return `${base}/chat/completions`;
}

function apiKey(endpoint: Endpoint): string | undefined {
  if (endpoint === "qa" && process.env.BLOG_QA_API_KEY) return process.env.BLOG_QA_API_KEY;
  return process.env.BLOG_AI_API_KEY || process.env.NVIDIA_API_KEY;
}

function modelName(endpoint: Endpoint): string {
  if (endpoint === "qa" && process.env.BLOG_QA_MODEL) return process.env.BLOG_QA_MODEL;
  return process.env.BLOG_AI_MODEL || DEFAULT_MODEL;
}

// The model is fully env-driven — set BLOG_AI_MODEL. NVIDIA retires models
// on a schedule (meta/llama-3.3-70b-instruct AND meta/llama-3.1-8b-instruct
// both went end-of-life 2026-08-26) and only provisions a subset per account,
// so a hardcoded default is fragile. List what YOUR key can actually call:
//   curl -s -H "Authorization: Bearer $NVIDIA_API_KEY" \
//     https://integrate.api.nvidia.com/v1/models | grep -o '"id":"[^"]*"'
// then confirm each with a tiny chat request (a listed model can still return
// 404 "not found for account" or 410 "Gone"). This default is the flagship
// current Nemotron; swap it for whatever your account serves reliably.
const DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

const TIMEOUT_MS = 120_000;
const MAX_RETRIES = 3;

// Prepended to the caller's system prompt. "detailed thinking off" is the
// documented switch for NVIDIA Nemotron reasoning models; "/no_think" does
// the same for Qwen3. Harmless to models that ignore them. Combined with the
// <think>-block stripping below, this keeps chain-of-thought out of the JSON
// and markdown the pipeline has to parse.
const NO_THINK_DIRECTIVE = "detailed thinking off\n/no_think";

export type BlogAiOk = { ok: true; text: string; tokensUsed: number };
export type BlogAiError = {
  ok: false;
  code: "not_configured" | "timeout" | "rate_limited" | "upstream_error" | "network_error" | "empty_response";
  message: string;
};
export type BlogAiResult = BlogAiOk | BlogAiError;

export function blogAiModelName(): string {
  return process.env.BLOG_AI_MODEL || DEFAULT_MODEL;
}

/** True when a distinct QA endpoint is configured (for the review-pane note). */
export function qaEndpointDistinct(): boolean {
  return Boolean(process.env.BLOG_QA_MODEL || process.env.BLOG_QA_BASE_URL || process.env.BLOG_QA_API_KEY);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type CallInput = {
  system: string;
  user: string;
  /** Upper bound on completion tokens. Blog drafts are long — default is generous. */
  maxTokens?: number;
  temperature?: number;
  /** "qa" routes to BLOG_QA_* when configured; default "write". */
  endpoint?: Endpoint;
};

/**
 * One logical LLM call, with timeout + retry. Returns the raw assistant text
 * (callers parse JSON out of it themselves) plus the total token count the
 * provider reported for this call.
 */
export async function callBlogAi({
  system,
  user,
  maxTokens = 6000,
  temperature = 0.5,
  endpoint = "write",
}: CallInput): Promise<BlogAiResult> {
  const key = apiKey(endpoint);
  if (!key) {
    return {
      ok: false,
      code: "not_configured",
      message: "AI blog generation is not configured. Set NVIDIA_API_KEY (or BLOG_AI_BASE_URL + BLOG_AI_API_KEY) and BLOG_AI_MODEL.",
    };
  }
  const url = chatCompletionsUrl(endpoint);

  const body = JSON.stringify({
    model: modelName(endpoint),
    messages: [
      { role: "system", content: `${NO_THINK_DIRECTIVE}\n\n${system}` },
      { role: "user", content: user },
    ],
    temperature,
    top_p: 0.95,
    max_tokens: maxTokens,
    stream: false,
  });

  let lastError: BlogAiError = { ok: false, code: "network_error", message: "The AI provider could not be reached." };

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    if (attempt > 0) {
      // Exponential backoff: 1s, 2s, 4s. Small jitter to avoid thundering herd.
      await sleep(2 ** (attempt - 1) * 1000 + Math.floor(Math.random() * 250));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body,
        signal: controller.signal,
      });

      if (response.status === 429) {
        lastError = { ok: false, code: "rate_limited", message: "The AI provider is rate-limiting requests. Try again in a minute." };
        continue;
      }
      if (response.status >= 500) {
        lastError = { ok: false, code: "upstream_error", message: `The AI provider returned ${response.status}. Retried and still failing.` };
        continue;
      }
      if (!response.ok) {
        // 4xx other than 429 — not retryable, surface it immediately.
        const detail = await response.text().catch(() => "");
        return {
          ok: false,
          code: "upstream_error",
          message: `The AI provider rejected the request (${response.status}).${detail ? ` ${truncate(detail, 300)}` : ""}`,
        };
      }

      const json = (await response.json()) as {
        choices?: { message?: { content?: string; reasoning_content?: string } }[];
        usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
      };
      // Ignore `reasoning_content` entirely; strip any inline <think>…</think>
      // and a leading "thinking process" preamble reasoning models emit
      // despite the no-think directive, so the pipeline parses clean output.
      const text = stripReasoning(json.choices?.[0]?.message?.content ?? "");
      if (!text) {
        lastError = { ok: false, code: "empty_response", message: "The AI provider returned an empty response (model may have spent the token budget on hidden reasoning — try a non-reasoning model)." };
        continue;
      }

      const tokensUsed =
        json.usage?.total_tokens ??
        (json.usage?.prompt_tokens ?? 0) + (json.usage?.completion_tokens ?? 0);

      return { ok: true, text, tokensUsed: Number.isFinite(tokensUsed) ? tokensUsed : 0 };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        lastError = { ok: false, code: "timeout", message: `The AI request timed out after ${TIMEOUT_MS / 1000}s.` };
      } else {
        lastError = { ok: false, code: "network_error", message: "Network error contacting the AI provider." };
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return lastError;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * Removes chain-of-thought that reasoning models leak into `content`:
 *  - `<think>…</think>` / `<reasoning>…</reasoning>` blocks (closed or not)
 *  - a leading "Here's a thinking process:" preamble up to the first real
 *    payload (a `{`/`[` or a markdown heading)
 */
function stripReasoning(raw: string): string {
  let text = raw.replace(/<(think|reasoning|thought)>[\s\S]*?<\/\1>/gi, "");
  // Unclosed think block (ran out of tokens mid-thought) — drop to the end.
  text = text.replace(/<(think|reasoning|thought)>[\s\S]*$/i, "");
  const preamble = /^\s*(?:here'?s?\s+(?:a|my)\s+thinking\s+process|thinking\s*:|let me think|reasoning\s*:)[\s\S]*?(?=\n\s*[{[]|\n#{1,6}\s|\n\s*```)/i;
  text = text.replace(preamble, "");
  return text.trim();
}

/**
 * Parses JSON out of an LLM response. Models wrap JSON in ```fences``` or add
 * a stray prose line despite instructions not to — so: try raw, then try
 * again after stripping fences and slicing to the outermost brace/bracket.
 * Throws with a clear message (including a snippet) if both fail.
 */
export function parseAiJson<T = unknown>(raw: string): T {
  const attempts = [raw, stripFences(raw), sliceToOutermost(stripFences(raw))];
  for (const candidate of attempts) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // try the next normalization
    }
  }
  throw new Error(`The AI response was not valid JSON. Got: ${truncate(raw.replace(/\s+/g, " ").trim(), 400)}`);
}

function stripFences(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced ? fenced[1] : text).trim();
}

function sliceToOutermost(text: string): string {
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  let start = -1;
  let close = "}";
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
    close = "]";
  } else {
    start = firstObj;
  }
  if (start === -1) return text;
  const end = text.lastIndexOf(close);
  return end > start ? text.slice(start, end + 1) : text;
}
