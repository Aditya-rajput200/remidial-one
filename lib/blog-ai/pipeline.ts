import "server-only";
import { callBlogAi, parseAiJson, type BlogAiError } from "@/lib/blog-ai/client";
import { OUTLINE_PROMPT, DRAFT_PROMPT, QA_REVIEW_PROMPT, renderPrompt } from "@/lib/prompts/blog";
import { resolveBusinessProfile, type BusinessContextOverride } from "@/lib/blog-ai/businessProfile";
import { splitDraftAndMeta, countWords } from "@/lib/blog-ai/markdown";
import { factsBlockForPrompt, type SourcedFact } from "@/lib/blog-ai/facts";
import {
  outlineResponseSchema,
  draftMetaSchema,
  qaReportSchema,
  type ApprovedOutline,
  type QaReport,
  type DraftMeta,
  type StructureFlags,
} from "@/lib/validation/blog-ai";

/**
 * Stage orchestration for the AI blog pipeline. Each function builds the
 * prompt, calls the LLM (timeout + retry live in callBlogAi), then parses and
 * shape-validates the response. On a parse failure the raw text is retried
 * once through parseAiJson's fence-stripping before we give up.
 *
 * Every result carries `tokensUsed` so the route can accumulate it onto the
 * draft record.
 */

export type StageError = { ok: false; error: string; code: BlogAiError["code"] | "invalid_shape"; tokensUsed: number };

export type OutlineResult = { ok: true; outline: ApprovedOutline; tokensUsed: number } | StageError;
export type DraftResult =
  | { ok: true; markdown: string; meta: DraftMeta; actualWordCount: number; tokensUsed: number }
  | StageError;
export type QaResult = { ok: true; report: QaReport; tokensUsed: number } | StageError;

type StageInputCommon = {
  businessContext?: BusinessContextOverride | null;
  /** Extra instruction appended to the prompt on a regenerate. */
  feedback?: string | null;
};

function withFeedback(prompt: string, feedback?: string | null): string {
  if (!feedback?.trim()) return prompt;
  return `${prompt}\n\nADDITIONAL INSTRUCTION FROM THE EDITOR (apply this, it overrides anything above that conflicts):\n${feedback.trim()}`;
}

const SYSTEM_JSON = "You are a meticulous assistant. Follow the instructions exactly and return only what is asked for.";

// --- stage 1: outline ------------------------------------------------------

export async function generateOutline(
  input: StageInputCommon & {
    topic: string;
    primaryKeyword: string;
    secondaryKeywords: string[];
    targetWordCount: number;
    searchIntent: string;
  },
): Promise<OutlineResult> {
  const profile = resolveBusinessProfile(input.businessContext);
  const user = withFeedback(
    renderPrompt(OUTLINE_PROMPT, {
      businessName: profile.businessName,
      industry: profile.industry,
      city: profile.city,
      brandVoice: profile.brandVoice,
      wordCount: input.targetWordCount,
      topic: input.topic,
      primaryKeyword: input.primaryKeyword,
      secondaryKeywords: input.secondaryKeywords.join(", ") || "(none)",
      searchIntent: input.searchIntent.toLowerCase(),
    }),
    input.feedback,
  );

  const call = await callBlogAi({ system: SYSTEM_JSON, user, maxTokens: 3000, temperature: 0.6 });
  if (!call.ok) return { ok: false, error: call.message, code: call.code, tokensUsed: 0 };

  try {
    const parsed = outlineResponseSchema.parse(parseAiJson(call.text));
    return { ok: true, outline: parsed, tokensUsed: call.tokensUsed };
  } catch (error) {
    return {
      ok: false,
      code: "invalid_shape",
      error: `The AI returned an outline in an unexpected shape. ${(error as Error).message}`,
      tokensUsed: call.tokensUsed,
    };
  }
}

// --- stage 2: draft ------------------------------------------------------------

function structureFlagsBlock(flags: StructureFlags | undefined): string {
  // Missing flag => include the block (backwards-compatible default).
  const f = {
    needsQuickSummaryTable: flags?.needsQuickSummaryTable ?? true,
    needsComparisonTable: flags?.needsComparisonTable ?? true,
    needsStepByStep: flags?.needsStepByStep ?? true,
  };
  return [
    `needsQuickSummaryTable: ${f.needsQuickSummaryTable}`,
    `needsComparisonTable: ${f.needsComparisonTable}`,
    `needsStepByStep: ${f.needsStepByStep}`,
  ].join("\n");
}

export async function generateDraft(
  input: StageInputCommon & {
    chosenTitle: string;
    approvedOutline: ApprovedOutline;
    primaryKeyword: string;
    secondaryKeywords: string[];
    targetWordCount: number;
    sourcedFacts: SourcedFact[];
  },
): Promise<DraftResult> {
  const profile = resolveBusinessProfile(input.businessContext);

  const user = withFeedback(
    renderPrompt(DRAFT_PROMPT, {
      businessName: profile.businessName,
      industry: profile.industry,
      city: profile.city,
      brandVoice: profile.brandVoice,
      wordCount: input.targetWordCount,
      chosenTitle: input.chosenTitle,
      approvedOutlineJson: JSON.stringify(input.approvedOutline, null, 2),
      structureFlags: structureFlagsBlock(input.approvedOutline.structureFlags),
      sourcedFacts: factsBlockForPrompt(input.sourcedFacts),
      primaryKeyword: input.primaryKeyword,
    }),
    input.feedback,
  );

  const call = await callBlogAi({ system: SYSTEM_JSON, user, maxTokens: 8000, temperature: 0.5 });
  if (!call.ok) return { ok: false, error: call.message, code: call.code, tokensUsed: 0 };

  const { body, metaRaw } = splitDraftAndMeta(call.text);
  if (!body || body.length < 200) {
    return {
      ok: false,
      code: "invalid_shape",
      error: "The AI returned a draft that was empty or far too short.",
      tokensUsed: call.tokensUsed,
    };
  }

  let meta: DraftMeta;
  try {
    meta = metaRaw ? draftMetaSchema.parse(parseAiJson(metaRaw)) : draftMetaSchema.parse({});
  } catch {
    // A malformed trailing block shouldn't sink an otherwise-good draft —
    // fall back to empty meta and let the QA stage / human catch gaps.
    meta = draftMetaSchema.parse({});
  }

  const actualWordCount = countWords(body);
  return { ok: true, markdown: body, meta, actualWordCount, tokensUsed: call.tokensUsed };
}

// --- stage 3: QA review ------------------------------------------------------

export async function runQaReview(input: {
  fullDraft: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  targetWordCount: number;
  metaDescription: string;
  sourcedFacts: SourcedFact[];
}): Promise<QaResult> {
  const user = renderPrompt(QA_REVIEW_PROMPT, {
    fullDraft: input.fullDraft,
    primaryKeyword: input.primaryKeyword,
    secondaryKeywords: input.secondaryKeywords.join(", ") || "(none)",
    wordCount: input.targetWordCount,
    metaDescription: input.metaDescription || "(none)",
    sourcedFacts: factsBlockForPrompt(input.sourcedFacts),
  });

  // Route to the separate QA endpoint (BLOG_QA_*) when configured — a
  // different model catches more of the writer model's blind spots.
  const call = await callBlogAi({ system: SYSTEM_JSON, user, maxTokens: 4000, temperature: 0.2, endpoint: "qa" });
  if (!call.ok) return { ok: false, error: call.message, code: call.code, tokensUsed: 0 };

  try {
    const report = qaReportSchema.parse(parseAiJson(call.text));
    return { ok: true, report, tokensUsed: call.tokensUsed };
  } catch (error) {
    return {
      ok: false,
      code: "invalid_shape",
      error: `The AI returned a QA report in an unexpected shape. ${(error as Error).message}`,
      tokensUsed: call.tokensUsed,
    };
  }
}
