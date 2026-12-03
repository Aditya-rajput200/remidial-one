import "server-only";
import type { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { estimateProfitability, quotePrice } from "@/lib/billing/money";
import { ensurePlanRevision } from "@/lib/billing/pricing";
import { revenueShareAt } from "@/lib/billing/ledger";
import type { BillingPolicy } from "@/lib/billing/policy";
import { BillingNotFoundError, BillingValidationError } from "@/lib/billing/errors";
import type { discountRuleSchema, planSchema, planUpdateSchema, revenueShareSchema } from "@/lib/validation/billing";

const planSelect = {
  id: true,
  name: true,
  description: true,
  billingCycle: true,
  kind: true,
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
  sortOrder: true,
  updatedAt: true,
  subjects: { select: { id: true, name: true } },
  _count: { select: { studentPackages: true, revisions: true } },
} as const;

export async function listPlans() {
  return prisma.package.findMany({ select: planSelect, orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { priceMinor: "asc" }] });
}

export async function planRevisions(planId: string) {
  return prisma.packageRevision.findMany({ where: { packageId: planId }, orderBy: { version: "desc" }, take: 50 });
}

const kindFor = (cycle: string) => (cycle === "MONTHLY" ? "MONTHLY" : "FIXED_CLASSES") as "MONTHLY" | "FIXED_CLASSES";

export async function createPlan(actorId: string, input: z.output<typeof planSchema>) {
  const plan = await prisma.$transaction(async (tx) => {
    const created = await tx.package.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        kind: kindFor(input.billingCycle),
        billingCycle: input.billingCycle,
        classCount: input.classCount,
        priceMinor: input.price,
        validityDays: input.validityDays,
        discountBps: input.discountBps ?? null,
        gradeFrom: input.gradeFrom ?? null,
        gradeTo: input.gradeTo ?? null,
        classDurationMinutes: input.classDurationMinutes,
        selfServe: input.selfServe,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        createdById: actorId,
        ...(input.subjectIds.length ? { subjects: { connect: input.subjectIds.map((id) => ({ id })) } } : {}),
      },
      select: { id: true },
    });
    await ensurePlanRevision(tx, created.id, actorId, "Plan created");
    return created;
  });
  await recordAuditLog({ actorId, action: AUDIT_ACTIONS.CATALOG_PACKAGE_CREATED, resourceType: "Package", resourceId: plan.id, metadata: { ...input } });
  return plan;
}

/**
 * Edits a plan and writes a new immutable revision when pricing changed.
 * Families who already bought keep their snapshot (StudentPackage carries its
 * own price), so a new price only ever affects future purchases.
 */
export async function updatePlan(actorId: string, planId: string, input: z.output<typeof planUpdateSchema>) {
  const before = await prisma.package.findUnique({ where: { id: planId }, select: planSelect });
  if (!before) throw new BillingNotFoundError("Plan not found");
  const gradeFrom = input.gradeFrom !== undefined ? input.gradeFrom : before.gradeFrom;
  const gradeTo = input.gradeTo !== undefined ? input.gradeTo : before.gradeTo;
  if (gradeFrom != null && gradeTo != null && gradeFrom > gradeTo) throw new BillingValidationError("Class range is reversed.");
  const cycle = input.billingCycle ?? before.billingCycle;
  const classCount = input.classCount ?? before.classCount;
  if (cycle === "SINGLE_CLASS" && classCount !== 1) throw new BillingValidationError("A single-class plan has exactly 1 class.");

  const result = await prisma.$transaction(async (tx) => {
    await tx.package.update({
      where: { id: planId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.billingCycle ? { billingCycle: input.billingCycle, kind: kindFor(input.billingCycle) } : {}),
        ...(input.classCount !== undefined ? { classCount: input.classCount } : {}),
        ...(input.price !== undefined ? { priceMinor: input.price } : {}),
        ...(input.validityDays !== undefined ? { validityDays: input.validityDays } : {}),
        ...(input.discountBps !== undefined ? { discountBps: input.discountBps } : {}),
        ...(input.gradeFrom !== undefined ? { gradeFrom: input.gradeFrom } : {}),
        ...(input.gradeTo !== undefined ? { gradeTo: input.gradeTo } : {}),
        ...(input.classDurationMinutes !== undefined ? { classDurationMinutes: input.classDurationMinutes } : {}),
        ...(input.selfServe !== undefined ? { selfServe: input.selfServe } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.subjectIds ? { subjects: { set: input.subjectIds.map((id) => ({ id })) } } : {}),
      },
    });
    return ensurePlanRevision(tx, planId, actorId, input.reason, input.effectiveFrom);
  });
  await recordAuditLog({
    actorId,
    action: result.created ? AUDIT_ACTIONS.FEE_PLAN_REVISED : AUDIT_ACTIONS.CATALOG_PACKAGE_UPDATED,
    resourceType: "Package",
    resourceId: planId,
    metadata: { before: { priceMinor: before.priceMinor, discountBps: before.discountBps, classCount: before.classCount, billingCycle: before.billingCycle }, changes: input, revision: result.version },
  });
  return { id: planId, revision: result.version, revised: result.created };
}

export function previewProfitability(policy: BillingPolicy, input: { priceMinor: number; discountBps: number; promoPercentBps?: number; teacherShareBps?: number }) {
  const quote = quotePrice(input.priceMinor, {
    cycleDiscountBps: input.discountBps,
    promo: input.promoPercentBps ? { percentBps: input.promoPercentBps, stackable: true } : null,
  });
  return {
    quote,
    estimate: estimateProfitability({
      quote,
      teacherShareBps: input.teacherShareBps ?? 7000,
      gatewayFeeBps: policy.estimatedGatewayFeeBps,
      otherDirectCostBps: policy.estimatedOtherDirectCostBps,
      targetMarginBps: policy.minPlatformMarginBps,
    }),
  };
}

export async function listDiscountRules() {
  return prisma.discountRule.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
}

export async function saveDiscountRule(actorId: string, input: z.output<typeof discountRuleSchema>, id?: string) {
  const data = {
    code: input.code ?? null,
    name: input.name,
    description: input.description ?? null,
    percentBps: input.percentBps ?? null,
    flatMinor: input.flat ?? null,
    maxDiscountMinor: input.maxDiscount ?? null,
    minOrderMinor: input.minOrder ?? null,
    cycles: input.cycles,
    packageIds: input.packageIds,
    validFrom: input.validFrom ?? null,
    validUntil: input.validUntil ?? null,
    maxRedemptions: input.maxRedemptions ?? null,
    stackable: input.stackable,
    isActive: input.isActive,
  };
  try {
    const row = id
      ? await prisma.discountRule.update({ where: { id }, data, select: { id: true } })
      : await prisma.discountRule.create({ data: { ...data, createdById: actorId }, select: { id: true } });
    await recordAuditLog({ actorId, action: AUDIT_ACTIONS.DISCOUNT_RULE_SAVED, resourceType: "DiscountRule", resourceId: row.id, metadata: { ...data, created: !id } });
    return row;
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new BillingValidationError("That promo code is already in use.");
    throw error;
  }
}

export async function listRevenueShares() {
  const rows = await prisma.revenueShareConfig.findMany({
    orderBy: [{ mentorId: "asc" }, { effectiveFrom: "desc" }],
    select: { id: true, mentorId: true, teacherShareBps: true, effectiveFrom: true, reason: true, createdAt: true, mentor: { select: { teacherCode: true, user: { select: { name: true } } } } },
  });
  return rows.map((r) => ({ ...r, mentorName: r.mentor?.user.name ?? null, teacherCode: r.mentor?.teacherCode ?? null }));
}

/**
 * Adds a revenue-share version. Never edits an old one, and refuses a
 * backdated change: earnings already recorded keep the share they were
 * computed with, so a backdated row would make history disagree with itself.
 */
export async function addRevenueShare(actorId: string, input: z.output<typeof revenueShareSchema>) {
  if (input.effectiveFrom.getTime() < Date.now() - 60_000) {
    throw new BillingValidationError("A share change can only take effect from now onwards. Past classes keep the share they were paid at.");
  }
  if (input.mentorId) {
    const m = await prisma.mentorProfile.findUnique({ where: { id: input.mentorId }, select: { id: true } });
    if (!m) throw new BillingNotFoundError("Teacher not found");
  }
  const before = input.mentorId ? await revenueShareAt(prisma, input.mentorId, new Date()) : null;
  const row = await prisma.revenueShareConfig.create({
    data: { mentorId: input.mentorId, teacherShareBps: input.teacherShareBps, effectiveFrom: input.effectiveFrom, reason: input.reason, createdById: actorId },
    select: { id: true },
  });
  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.REVENUE_SHARE_CHANGED,
    resourceType: "RevenueShareConfig",
    resourceId: row.id,
    metadata: { mentorId: input.mentorId, teacherShareBps: input.teacherShareBps, previousBps: before?.bps ?? null, effectiveFrom: input.effectiveFrom.toISOString(), reason: input.reason },
  });
  return row;
}
