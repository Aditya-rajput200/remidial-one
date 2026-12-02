import "server-only";
import { effectiveQuestion } from "@/lib/assessment/questionView";
import { rubricSchema } from "@/lib/validation/question";
import { gateAiEvaluation } from "@/lib/assessment/ai/rubricGate";
import { prisma } from "@/lib/db/prisma";
import { getAIProvider } from "@/lib/ai/provider";
import type { Prisma } from "@/lib/generated/prisma/client";

const SYSTEM_PROMPT = `You are assisting a teacher grading a subjective exam answer. You NEVER finalize a grade — you only
suggest one, which the teacher can accept, edit, or reject. Given the question, the maximum marks, an optional expected
answer and marking criteria (each with an id and maximum), and the student's answer, respond with ONLY a JSON object:
{ "suggestedMarks": <number, 0..maxMarks — must equal the sum of criteria marks when criteria are given>,
  "criteria": [{ "id": "<criterion id>", "marks": <0..that criterion's max>, "evidence": "<short quote or reason from the answer>" }],
  "confidence": <0..1, how sure you are of these marks>,
  "readability": "CLEAR" | "PARTIAL" | "UNREADABLE",
  "keyPointsFound": ["..."], "missingConcepts": ["..."], "incorrectConcepts": ["..."], "suggestedFeedback": "..." }
Use "UNREADABLE" (and no marks) if you cannot read the answer. Be specific and grounded only in what the student actually
wrote — never invent content they didn't write. Lower your confidence whenever the answer is ambiguous.`;

export type SuggestEvaluationResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "request_failed" | "not_applicable" };

export async function suggestEvaluation(evaluationId: string): Promise<SuggestEvaluationResult> {
  const evaluation = await prisma.evaluation.findUnique({
    where: { id: evaluationId },
    include: {
      questionAttempt: {
        include: { question: true, questionVersion: true, moduleQuestion: true, answer: { include: { attachments: true } } },
      },
    },
  });
  if (!evaluation) return { ok: false, reason: "not_applicable" };

  const { moduleQuestion, answer } = evaluation.questionAttempt;
  // Judge against the version the student actually saw (Phase 3b).
  const question = effectiveQuestion(evaluation.questionAttempt.question, evaluation.questionAttempt.questionVersion);
  const content = question.content as { expectedAnswer?: string; rubric?: string; instructions?: string };
  const structuredRubric = rubricSchema.safeParse(question.rubric);
  const maxMarks = Number(moduleQuestion.marks);

  const provider = await getAIProvider();
  const userPrompt = [
    `Question: ${question.text}`,
    `Maximum marks: ${maxMarks}`,
    content.expectedAnswer ? `Expected answer: ${content.expectedAnswer}` : null,
    content.rubric ? `Rubric: ${content.rubric}` : null,
    structuredRubric.success
      ? `Marking criteria:\n${structuredRubric.data.criteria
          .map((c) => `- id "${c.id}": ${c.description} (max ${c.maxMarks})${c.keyPoints.length ? `: ${c.keyPoints.join("; ")}` : ""}`)
          .join("\n")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const attachment = answer?.attachments[0];
  const response = attachment
    ? await provider.generateVision({
        system: SYSTEM_PROMPT,
        user: `${userPrompt}\n\nThe student's answer is the attached image (handwritten or photographed work).`,
        imageDataUrl: attachment.fileUrl,
      })
    : await provider.generateText({
        system: SYSTEM_PROMPT,
        user: `${userPrompt}\n\nStudent's answer: ${(answer?.response as { text?: string } | undefined)?.text ?? "(no answer provided)"}`,
      });

  if (!response.ok) return response;

  let parsed: {
    suggestedMarks?: number;
    criteria?: unknown;
    confidence?: unknown;
    readability?: unknown;
    keyPointsFound?: string[];
    missingConcepts?: string[];
    incorrectConcepts?: string[];
    suggestedFeedback?: string;
  };
  try {
    parsed = JSON.parse(extractJsonObject(response.data));
  } catch {
    return { ok: false, reason: "request_failed" };
  }

  // Server-side gate: rubric-consistent, clamped, confidence-checked. Never final.
  const gate = gateAiEvaluation(parsed, question.rubric, maxMarks);
  const suggestedMarks = gate.suggestedMarks;
  const gateFields = {
    criteria: gate.criteria === null ? undefined : (gate.criteria as unknown as Prisma.InputJsonValue),
    confidence: gate.confidence,
    readability: gate.readability,
  };

  await prisma.aIEvaluation.upsert({
    where: { evaluationId },
    update: {
      suggestedMarks,
      keyPointsFound: parsed.keyPointsFound ?? [],
      missingConcepts: parsed.missingConcepts ?? [],
      incorrectConcepts: parsed.incorrectConcepts ?? [],
      suggestedFeedback: parsed.suggestedFeedback ?? null,
      model: provider.visionModelName && attachment ? provider.visionModelName : provider.modelName,
      rawResponse: parsed as Prisma.InputJsonValue,
      ...gateFields,
    },
    create: {
      evaluationId,
      suggestedMarks,
      keyPointsFound: parsed.keyPointsFound ?? [],
      missingConcepts: parsed.missingConcepts ?? [],
      incorrectConcepts: parsed.incorrectConcepts ?? [],
      suggestedFeedback: parsed.suggestedFeedback ?? null,
      model: attachment ? provider.visionModelName : provider.modelName,
      rawResponse: parsed as Prisma.InputJsonValue,
      ...gateFields,
    },
  });

  // Queue reason drives the educator's sort order; re-evaluations keep theirs.
  await prisma.evaluation.update({
    where: { id: evaluationId },
    data: {
      ...(evaluation.status === "PENDING" ? { status: "AI_SUGGESTED" as const } : {}),
      ...(evaluation.queueReason === "REEVALUATION" ? {} : { queueReason: gate.queueReason }),
    },
  });

  return { ok: true };
}

function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) return text.slice(start, end + 1);
  return text;
}
