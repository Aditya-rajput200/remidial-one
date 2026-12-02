import { isSubjectiveType } from "@/lib/assessment/scoring";
import { rubricSchema, type QuestionTypeKey } from "@/lib/validation/question";

/**
 * Pure: what must be true of a version before a reviewer sees it. Exported
 * for tests. Returns human-readable problems (empty = ready).
 */
export function reviewReadinessProblems(input: {
  type: string;
  topicId: string | null;
  topicInSyllabus: boolean;
  rubric: unknown;
  explanation: string | null;
  defaultMarks?: number;
}): string[] {
  const problems: string[] = [];
  if (!input.topicId) problems.push("Classify the question under a topic.");
  else if (!input.topicInSyllabus) problems.push("Move it to a topic in a board syllabus (Admin → Curriculum); unassigned catalog topics can't be selected for students.");
  if (isSubjectiveType(input.type as QuestionTypeKey)) {
    const rubric = rubricSchema.safeParse(input.rubric);
    if (!rubric.success) problems.push("Written-answer questions need a marking rubric (criteria with marks).");
    else if (input.defaultMarks !== undefined) {
      const total = rubric.data.criteria.reduce((sum, c) => sum + c.maxMarks, 0);
      if (Math.abs(total - input.defaultMarks) > 1e-9) problems.push(`The rubric adds up to ${total} but the question is worth ${input.defaultMarks}; make them match.`);
    }
  } else if (!input.explanation?.trim()) {
    problems.push("Add an explanation — students see it after answering.");
  }
  return problems;
}

/** Pure: may `actorId` decide on a version written by `authorIds`? Reviewer ≠ author, always. */
export function canReviewVersion(actorId: string, authorIds: (string | null | undefined)[]): boolean {
  return !authorIds.includes(actorId);
}
