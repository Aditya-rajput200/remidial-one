import "server-only";
import { after } from "next/server";
import { recomputeMastery, recordEvidenceForAttempt } from "@/lib/mastery/service";
import { awardForPublishedAttempt } from "@/lib/gamification/award";

/**
 * Everything that follows a result becoming PUBLISHED and that the student
 * shouldn't wait for (§B10 "don't block submission"): evidence → mastery →
 * XP/badges. Runs after the response when called inside a request (Next's
 * after()); runs inline otherwise (scripts, tests). Failures are logged and
 * self-heal on the next publish or via scripts/rebuild-mastery.ts.
 */
export function scheduleLearningUpdate(studentAssessmentId: string) {
  const task = async () => {
    try {
      const { studentId, topicIds } = await recordEvidenceForAttempt(studentAssessmentId);
      const changes = await recomputeMastery(studentId, topicIds);
      await awardForPublishedAttempt(studentAssessmentId, changes);
    } catch (error) {
      console.error("learning update failed", studentAssessmentId, error);
    }
  };
  try {
    after(task);
  } catch {
    // Not inside a request scope.
    void task();
  }
}
