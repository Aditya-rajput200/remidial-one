import { financeRoute, readJson } from "@/lib/finance/route";
import { updatePayoutStatus } from "@/lib/finance/teachers";
import { payoutUpdateSchema } from "@/lib/finance/validation";
import { parseYmd, startOf } from "@/lib/finance/periods";

export const PATCH = financeRoute<{ id: string }>(
  "payouts.manage",
  async ({ user, request, params }) => {
    const input = payoutUpdateSchema.parse(await readJson(request));
    const ymd = input.paidAt ? parseYmd(input.paidAt) : null;
    return updatePayoutStatus(user.id, params.id, { ...input, paidAt: ymd ? startOf(ymd) : null });
  },
  { limit: 60 },
);
