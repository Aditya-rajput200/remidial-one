import { financeRoute, readJson } from "@/lib/finance/route";
import { closePeriod, periodDetail, reopenPeriod } from "@/lib/finance/closing";
import { periodActionSchema } from "@/lib/finance/validation";

export const GET = financeRoute<{ month: string }>("finance.read", async ({ params }) => periodDetail(params.month));

export const POST = financeRoute<{ month: string }>(
  "finance.close",
  async ({ user, request, params }) => {
    const action = periodActionSchema.parse(await readJson(request));
    return action.action === "close" ? closePeriod(user.id, params.month, action.checklist, action.note) : reopenPeriod(user.id, params.month, action.reason);
  },
  { limit: 20 },
);
