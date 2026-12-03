import { z } from "zod";
import { financeRoute, readJson } from "@/lib/finance/route";
import { getFinancePolicy, saveFinancePolicy } from "@/lib/finance/policy.server";
import { financePolicySchema, ACCOUNTING_BASIS } from "@/lib/finance/policy";
import { FinanceValidationError } from "@/lib/finance/errors";

export const GET = financeRoute("finance.read", async () => ({ policy: await getFinancePolicy(), accountingBasis: ACCOUNTING_BASIS }));

const patchSchema = z.object({
  changes: financePolicySchema.omit({ profitTargets: true }).partial().default({}),
  /** A new profit target entry. History is append-only; past months keep the target they had. */
  target: z
    .object({
      pct: z.number().min(0).max(100),
      effectiveFrom: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
      note: z.string().trim().max(300).nullish(),
    })
    .optional(),
  reason: z.string().trim().min(5, "Say why this is changing (5+ characters)").max(300),
});

export const PATCH = financeRoute("finance.manage", async ({ user, request }) => {
  const body = patchSchema.parse(await readJson(request));
  const { saved: _saved, updatedAt: _updatedAt, ...current } = await getFinancePolicy();
  void _saved;
  void _updatedAt;
  let profitTargets = current.profitTargets;
  if (body.target) {
    const bps = Math.round(body.target.pct * 100);
    if (bps !== body.target.pct * 100) throw new FinanceValidationError("Use at most two decimals for the target %.");
    profitTargets = [
      ...current.profitTargets.filter((t) => t.effectiveFrom !== body.target!.effectiveFrom),
      { bps, effectiveFrom: body.target.effectiveFrom, setById: user.id, setAt: new Date().toISOString(), note: body.target.note ?? null },
    ].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
  }
  const policy = await saveFinancePolicy({ ...current, ...body.changes, profitTargets }, user.id, body.reason);
  return { policy };
});
