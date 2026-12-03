import { financeRoute, readJson } from "@/lib/finance/route";
import { createPayout, listPayouts } from "@/lib/finance/teachers";
import { payoutCreateSchema } from "@/lib/finance/validation";
import { keyToDateColumn } from "@/lib/finance/periods";

export const GET = financeRoute("finance.read", async ({ request }) => {
  const sp = request.nextUrl.searchParams;
  return { payouts: await listPayouts({ status: sp.get("status") || undefined, month: sp.get("month") || undefined }) };
});

export const POST = financeRoute(
  "payouts.manage",
  async ({ user, request }) => {
    const input = payoutCreateSchema.parse(await readJson(request));
    return createPayout(user.id, { ...input, scheduledFor: input.scheduledFor ? keyToDateColumn(input.scheduledFor) : null });
  },
  { limit: 60 },
);
