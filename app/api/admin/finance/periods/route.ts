import { financeRoute } from "@/lib/finance/route";
import { listPeriods } from "@/lib/finance/closing";

export const GET = financeRoute("finance.read", async () => ({ periods: await listPeriods() }));
