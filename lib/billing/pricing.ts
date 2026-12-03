import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { quotePrice, type PriceQuote } from "@/lib/billing/money";
import { effectiveCycleDiscountBps, type BillingCycle, type BillingPolicy, type BillingProfile } from "@/lib/billing/policy";
import { BillingNotFoundError, BillingValidationError } from "@/lib/billing/errors";

/** "Class 9", "Grade 10", "9th", "IX" (not supported) -> 9 / 10 / 9 / null. */
export function classNumberFromGrade(grade: string | null | undefined): number | null {
  if (!grade) return null;
  const m = grade.match(/\d{1,2}/);
  if (!m) return null;
  const n = Number(m[0]);
  return n >= 1 && n <= 12 ? n : null;
}

const planSelect = {
  id: true,
  name: true,
  description: true,
  billingCycle: true,
  classCount: true,
  priceMinor: true,
  currency: true,
  validityDays: true,
  discountBps: true,
  gradeFrom: true,
  gradeTo: true,
  classDurationMinutes: true,
  selfServe: true,
  isActive: true,
  kind: true,
  sortOrder: true,
  subjects: { select: { id: true, name: true } },
} satisfies Prisma.PackageSelect;

export type PlanRow = Prisma.PackageGetPayload<{ select: typeof planSelect }>;

export function planFitsClass(plan: Pick<PlanRow, "gradeFrom" | "gradeTo">, classNumber: number | null): boolean {
  if (plan.gradeFrom == null && plan.gradeTo == null) return true;
  if (classNumber == null) return false;
  return (plan.gradeFrom ?? 1) <= classNumber && classNumber <= (plan.gradeTo ?? 12);
}

export type PromoRule = {
  id: string;
  code: string | null;
  percentBps: number | null;
  flatMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  stackable: boolean;
};

/** Looks up a promo code and checks every eligibility rule. Throws a parent-readable reason. */
export async function findPromo(code: string, plan: { id: string; billingCycle: BillingCycle }, now = new Date()): Promise<PromoRule> {
  const rule = await prisma.discountRule.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!rule || !rule.isActive) throw new BillingValidationError("That promo code isn't valid.");
  if (rule.validFrom && rule.validFrom > now) throw new BillingValidationError("That promo code isn't active yet.");
  if (rule.validUntil && rule.validUntil < now) throw new BillingValidationError("That promo code has expired.");
  if (rule.maxRedemptions != null && rule.redemptionCount >= rule.maxRedemptions) throw new BillingValidationError("That promo code has been fully used.");
  if (rule.cycles.length > 0 && !rule.cycles.includes(plan.billingCycle)) throw new BillingValidationError("That promo code doesn't apply to this payment option.");
  if (rule.packageIds.length > 0 && !rule.packageIds.includes(plan.id)) throw new BillingValidationError("That promo code doesn't apply to this plan.");
  return rule;
}

export type PlanQuote = {
  plan: PlanRow;
  quote: PriceQuote;
  cycleDiscountBps: number;
  promo: PromoRule | null;
  perClassMinor: number;
};

/** The authoritative price of a plan for a parent. Everything here comes from the database. */
export async function quotePlan(args: {
  planId: string;
  promoCode?: string | null;
  policy: BillingPolicy;
  profile: BillingProfile;
  requireSelfServe: boolean;
}): Promise<PlanQuote> {
  const plan = await prisma.package.findUnique({ where: { id: args.planId }, select: planSelect });
  if (!plan || !plan.isActive || (args.requireSelfServe && !plan.selfServe)) throw new BillingNotFoundError("That plan isn't available.");
  const classes = plan.classCount ?? 0;
  if (classes <= 0) throw new BillingValidationError("This plan has no class count set yet. Ask your counsellor.");

  const promo = args.promoCode?.trim() ? await findPromo(args.promoCode, plan) : null;
  const cycleDiscountBps = effectiveCycleDiscountBps(plan, args.policy);
  const quote = quotePrice(plan.priceMinor, {
    cycleDiscountBps,
    promo,
    taxRateBps: args.profile.taxRateBps,
    pricesIncludeTax: args.profile.pricesIncludeTax,
  });
  if (promo && !quote.promoApplied) {
    if (quote.promoRejectedReason === "MIN_ORDER") throw new BillingValidationError("This order is below the promo code's minimum value.");
  }
  return { plan, quote, cycleDiscountBps, promo: quote.promoApplied ? promo : null, perClassMinor: Math.round(quote.finalMinor / classes) };
}

/** Plans a parent may buy for a child of the given class, cheapest first within each cycle. */
export async function listSelfServePlans(classNumber: number | null) {
  const plans = await prisma.package.findMany({
    where: { isActive: true, selfServe: true, classCount: { gt: 0 } },
    select: planSelect,
    orderBy: [{ sortOrder: "asc" }, { priceMinor: "asc" }],
  });
  return plans.filter((p) => planFitsClass(p, classNumber));
}

function revisionSnapshot(plan: PlanRow) {
  return {
    name: plan.name,
    billingCycle: plan.billingCycle,
    kind: plan.kind,
    classCount: plan.classCount,
    priceMinor: plan.priceMinor,
    currency: plan.currency,
    discountBps: plan.discountBps,
    validityDays: plan.validityDays,
    gradeFrom: plan.gradeFrom,
    gradeTo: plan.gradeTo,
    classDurationMinutes: plan.classDurationMinutes,
    selfServe: plan.selfServe,
    isActive: plan.isActive,
    subjectIds: plan.subjects.map((s) => s.id),
  };
}

/**
 * Writes a new immutable revision if the plan's pricing differs from its
 * latest one (or it has none). Returns the current revision id.
 */
export async function ensurePlanRevision(
  tx: Prisma.TransactionClient,
  planId: string,
  actorId: string | null,
  reason?: string,
  effectiveFrom?: Date,
): Promise<{ id: string; version: number; created: boolean }> {
  const plan = await tx.package.findUniqueOrThrow({ where: { id: planId }, select: planSelect });
  const snapshot = revisionSnapshot(plan);
  const latest = await tx.packageRevision.findFirst({ where: { packageId: planId }, orderBy: { version: "desc" }, select: { id: true, version: true, snapshot: true } });
  if (latest && JSON.stringify(latest.snapshot) === JSON.stringify(snapshot)) return { id: latest.id, version: latest.version, created: false };
  const created = await tx.packageRevision.create({
    data: {
      packageId: planId,
      version: (latest?.version ?? 0) + 1,
      snapshot: snapshot as unknown as Prisma.InputJsonValue,
      effectiveFrom: effectiveFrom ?? new Date(),
      changedById: actorId,
      reason: reason ?? (latest ? "Plan updated" : "Initial version"),
    },
    select: { id: true, version: true },
  });
  return { ...created, created: true };
}
