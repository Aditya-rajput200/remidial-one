import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Persistent, duplicate-proof job execution (no in-memory timers).
 *
 * (job, windowKey) is unique in JobRun, so two cron invocations for the same
 * window — Vercel retries, an overlapping manual "Run now" — can't both run.
 * A FAILED run may be retried up to MAX_ATTEMPTS; a RUNNING row older than
 * STALE_AFTER_MS is treated as a crashed run and taken over.
 */

const MAX_ATTEMPTS = 3;
const STALE_AFTER_MS = 30 * 60 * 1000;

export type JobResult = { job: string; windowKey: string; status: "ran" | "skipped" | "failed"; summary?: unknown; error?: string };

export async function runJob(job: string, windowKey: string, fn: () => Promise<unknown>, opts: { force?: boolean } = {}): Promise<JobResult> {
  let runId: string;
  try {
    const row = await prisma.jobRun.create({ data: { job, windowKey }, select: { id: true } });
    runId = row.id;
  } catch {
    const existing = await prisma.jobRun.findUnique({ where: { job_windowKey: { job, windowKey } } });
    if (!existing) return { job, windowKey, status: "skipped", error: "Could not claim the job" };
    const stale = existing.status === "RUNNING" && Date.now() - existing.startedAt.getTime() > STALE_AFTER_MS;
    const retryable = existing.status === "FAILED" && existing.attempts < MAX_ATTEMPTS;
    if (!(stale || retryable || (opts.force && existing.status !== "RUNNING"))) {
      return { job, windowKey, status: "skipped", summary: existing.summary ?? undefined };
    }
    // Conditional claim so two retriers can't both win.
    const claimed = await prisma.jobRun.updateMany({
      where: { id: existing.id, status: existing.status, attempts: existing.attempts },
      data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), finishedAt: null, error: null },
    });
    if (claimed.count === 0) return { job, windowKey, status: "skipped" };
    runId = existing.id;
  }

  try {
    const summary = await fn();
    await prisma.jobRun.update({
      where: { id: runId },
      data: { status: "SUCCEEDED", finishedAt: new Date(), summary: (summary ?? null) as Prisma.InputJsonValue },
    });
    return { job, windowKey, status: "ran", summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[billing] job ${job} (${windowKey}) failed`, error);
    await prisma.jobRun.update({ where: { id: runId }, data: { status: "FAILED", finishedAt: new Date(), error: message.slice(0, 2000) } });
    return { job, windowKey, status: "failed", error: message };
  }
}

export async function recentJobRuns(limit = 50) {
  return prisma.jobRun.findMany({ where: { job: { startsWith: "billing." } }, orderBy: { startedAt: "desc" }, take: limit });
}
