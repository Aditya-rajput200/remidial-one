import { financeRoute } from "@/lib/finance/route";
import { recentFinanceJobRuns, runFinanceJobs } from "@/lib/finance/jobs";

export const maxDuration = 300;

export const GET = financeRoute("finance.read", async () => ({ runs: await recentFinanceJobRuns() }));

/** "Run now": same idempotent jobs as the cron; windows already done are skipped. */
export const POST = financeRoute("finance.manage", async () => ({ results: await runFinanceJobs() }), { limit: 6 });
