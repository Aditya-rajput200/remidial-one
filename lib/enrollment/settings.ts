import "server-only";
import { prisma } from "@/lib/db/prisma";
import { readSetting, writeSetting } from "@/lib/settings/appSettings";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { isRazorpayConfigured } from "@/lib/payments/razorpay";
import { DEFAULT_DEMO_PRICING, describePricing, type DemoPricingConfig } from "@/lib/demo-bookings/pricing";
import {
  DEFAULT_ENROLLMENT_OPTIONS,
  DEMO_PRICING_KEY,
  ENROLLMENT_OPTIONS_KEY,
  enrollmentOptionsSchema,
  type ClassGroup,
  type EnrollmentBootstrap,
  type EnrollmentOptions,
  type EnrollmentPlan,
  type PublicDemoPricing,
} from "./config";

/**
 * Enrollment + demo pricing configuration, read fresh from the database on
 * every request (no module cache), so a change in Admin → Enrollment & demos
 * reaches the very next family that opens /enroll — no redeploy.
 */

function sanitizePricing(raw: Partial<DemoPricingConfig> | null): DemoPricingConfig {
  if (!raw) return { ...DEFAULT_DEMO_PRICING };
  const int = (v: unknown, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : fallback);
  return {
    active: typeof raw.active === "boolean" ? raw.active : DEFAULT_DEMO_PRICING.active,
    currency: typeof raw.currency === "string" ? raw.currency : DEFAULT_DEMO_PRICING.currency,
    initialFeeMinor: int(raw.initialFeeMinor, DEFAULT_DEMO_PRICING.initialFeeMinor),
    includedDemos: Math.max(1, int(raw.includedDemos, DEFAULT_DEMO_PRICING.includedDemos)),
    additionalAllowed: typeof raw.additionalAllowed === "boolean" ? raw.additionalAllowed : DEFAULT_DEMO_PRICING.additionalAllowed,
    additionalFeesMinor: Array.isArray(raw.additionalFeesMinor)
      ? raw.additionalFeesMinor.filter((f): f is number => Number.isInteger(f) && f >= 0)
      : [...DEFAULT_DEMO_PRICING.additionalFeesMinor],
    maxDemosPerLead: raw.maxDemosPerLead == null ? null : Math.max(1, int(raw.maxDemosPerLead, 1)),
  };
}

export async function getDemoPricing(): Promise<{ config: DemoPricingConfig; saved: boolean; updatedAt: Date | null; storageReady: boolean }> {
  const read = await readSetting<Partial<DemoPricingConfig>>(DEMO_PRICING_KEY);
  return { config: sanitizePricing(read.value), saved: read.value !== null, updatedAt: read.updatedAt, storageReady: read.storageReady };
}

export async function saveDemoPricing(next: DemoPricingConfig, actorId: string): Promise<DemoPricingConfig> {
  const before = (await getDemoPricing()).config;
  await writeSetting(DEMO_PRICING_KEY, next, actorId);
  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.DEMO_PRICING_UPDATED,
    resourceType: "AppSetting",
    resourceId: DEMO_PRICING_KEY,
    metadata: { before, after: next, summary: describePricing(next) },
  });
  return next;
}

export async function getEnrollmentOptions(): Promise<{ options: EnrollmentOptions; saved: boolean; updatedAt: Date | null; storageReady: boolean }> {
  const read = await readSetting<unknown>(ENROLLMENT_OPTIONS_KEY);
  if (read.value) {
    const parsed = enrollmentOptionsSchema.safeParse(read.value);
    if (parsed.success) return { options: parsed.data, saved: true, updatedAt: read.updatedAt, storageReady: read.storageReady };
    console.error("[enrollment] stored enrollment options are invalid; using defaults", parsed.error.issues.slice(0, 3));
  }
  return { options: DEFAULT_ENROLLMENT_OPTIONS, saved: false, updatedAt: read.updatedAt, storageReady: read.storageReady };
}

export async function saveEnrollmentOptions(next: EnrollmentOptions, actorId: string): Promise<EnrollmentOptions> {
  const before = (await getEnrollmentOptions()).options;
  await writeSetting(ENROLLMENT_OPTIONS_KEY, next, actorId);
  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.ENROLLMENT_OPTIONS_UPDATED,
    resourceType: "AppSetting",
    resourceId: ENROLLMENT_OPTIONS_KEY,
    metadata: { before, after: next },
  });
  return next;
}

/** Recent pricing/options changes for the settings page's history panel. */
export async function configHistory(limit = 20) {
  const rows = await prisma.auditLog.findMany({
    where: { action: { in: [AUDIT_ACTIONS.DEMO_PRICING_UPDATED, AUDIT_ACTIONS.ENROLLMENT_OPTIONS_UPDATED] } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, action: true, createdAt: true, metadata: true, actor: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    at: r.createdAt.toISOString(),
    actor: r.actor?.name ?? "System",
    summary:
      r.action === AUDIT_ACTIONS.DEMO_PRICING_UPDATED
        ? String((r.metadata as { summary?: string } | null)?.summary ?? "Demo pricing changed")
        : "Enrollment options changed",
  }));
}

export function toPublicPricing(config: DemoPricingConfig): PublicDemoPricing {
  return {
    active: config.active,
    currency: config.currency,
    initialFeeMinor: config.initialFeeMinor,
    includedDemos: config.includedDemos,
    additionalAllowed: config.additionalAllowed,
    additionalFeesMinor: config.additionalFeesMinor,
    maxDemosPerLead: config.maxDemosPerLead,
    summary: describePricing(config),
    paymentsEnabled: isRazorpayConfigured(),
  };
}

function isMissingTable(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2021";
}

/**
 * Plans offered for each class group. The mapping is data, not code: a plan
 * is offered for a group when one of its LearningPlanFee rows overlaps the
 * group's classes (edited at /admin/plans), optionally narrowed by the
 * group's planCodes (edited at Admin → Enrollment & demos). A plan with no fee
 * row for the group is still offered when explicitly listed, with the price
 * left for the counsellor to confirm.
 */
export async function plansByClassGroup(groups: ClassGroup[]): Promise<{ plansByGroup: Record<string, EnrollmentPlan[]>; plansReady: boolean }> {
  let plans;
  try {
    plans = await prisma.learningPlan.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        tagline: true,
        description: true,
        bestFor: true,
        isFeatured: true,
        features: true,
        basePlan: { select: { name: true, features: true } },
        fees: { orderBy: { gradeFrom: "asc" } },
      },
    });
  } catch (error) {
    // The learning-plans migration not deployed yet: enrollment still works,
    // and the counsellor recommends a plan on the call.
    if (isMissingTable(error)) return { plansByGroup: Object.fromEntries(groups.map((g) => [g.key, []])), plansReady: false };
    throw error;
  }

  const out: Record<string, EnrollmentPlan[]> = {};
  for (const g of groups) {
    out[g.key] = plans.flatMap((p): EnrollmentPlan[] => {
      const explicit = g.planCodes.length > 0;
      if (explicit && !g.planCodes.includes(p.code)) return [];
      // The fee row covering the most classes of this group (lowest first on ties).
      const overlapping = p.fees
        .map((f) => ({ f, overlap: Math.min(f.gradeTo, g.gradeTo) - Math.max(f.gradeFrom, g.gradeFrom) + 1 }))
        .filter((x) => x.overlap > 0)
        .sort((a, b) => b.overlap - a.overlap || a.f.gradeFrom - b.f.gradeFrom);
      const fee = overlapping[0]?.f ?? null;
      if (!fee && !explicit) return [];
      return [
        {
          id: p.id,
          code: p.code,
          name: p.name,
          tagline: p.tagline,
          description: p.description,
          bestFor: p.bestFor,
          isFeatured: p.isFeatured,
          features: p.features,
          basePlan: p.basePlan,
          rateMinor: fee?.rateMinor ?? null,
          rateMaxMinor: fee?.rateMaxMinor ?? null,
          currency: fee?.currency ?? "INR",
          feeNote: fee?.note ?? null,
          feeLabel: fee ? (fee.gradeFrom === fee.gradeTo ? `Class ${fee.gradeFrom}` : `Classes ${fee.gradeFrom}–${fee.gradeTo}`) : null,
        },
      ];
    });
  }
  return { plansByGroup: out, plansReady: true };
}

export async function enrollmentBootstrap(): Promise<EnrollmentBootstrap> {
  const [{ options }, { config }] = await Promise.all([getEnrollmentOptions(), getDemoPricing()]);
  let subjects = options.subjects;
  if (subjects.length === 0) {
    const rows = await prisma.subject.findMany({ where: { isPublished: true }, orderBy: { name: "asc" }, select: { name: true } });
    subjects = rows.map((r) => r.name);
  }
  const { plansByGroup, plansReady } = await plansByClassGroup(options.classGroups);
  return { options: { ...options, subjects }, plansByGroup, plansReady, demo: toPublicPricing(config) };
}
