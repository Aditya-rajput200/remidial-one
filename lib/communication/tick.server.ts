import "server-only";
import { finalizeCampaigns, materializePending, promoteDueCampaigns } from "@/lib/communication/campaigns.server";
import { runDueExecutions, scanAutomationTriggers } from "@/lib/communication/automations.server";
import { processEmailQueue } from "@/lib/communication/queue.server";

/**
 * One scheduler pass. Every step is safe to run concurrently with another
 * pass (atomic claims + unique keys), so an overlapping cron call or a
 * "process now" kick after launch can't double-send.
 */
export async function runCommunicationTick(opts: { budgetMs?: number } = {}) {
  const budget = opts.budgetMs ?? 50_000;
  const started = Date.now();
  const promoted = await promoteDueCampaigns();
  const materialized = await materializePending();
  const triggers = await scanAutomationTriggers();
  const executions = await runDueExecutions(Math.min(15_000, budget / 3));
  const remaining = Math.max(5_000, budget - (Date.now() - started));
  const queue = await processEmailQueue({ budgetMs: remaining });
  await finalizeCampaigns();
  return { promoted: promoted.length, materialized, triggers, executions, queue, ms: Date.now() - started };
}
