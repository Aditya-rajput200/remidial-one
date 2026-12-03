import "server-only";
import { prisma } from "@/lib/db/prisma";
import { classNumbers } from "@/lib/matching/classes";
import type { PlanFeeInput } from "@/lib/validation/learningPlans";
import { feeForClass, type StudentPlansResponse } from "@/lib/plans/shared";

export const planFeeSelect = {
  id: true,
  gradeFrom: true,
  gradeTo: true,
  stageLabel: true,
  rateMinor: true,
  rateMaxMinor: true,
  currency: true,
  note: true,
} as const;

export const adminPlanSelect = {
  id: true,
  code: true,
  name: true,
  tagline: true,
  description: true,
  bestFor: true,
  features: true,
  basePlanId: true,
  isFeatured: true,
  isActive: true,
  sortOrder: true,
  updatedAt: true,
  fees: { select: planFeeSelect, orderBy: { gradeFrom: "asc" } },
} as const;

export function feeRows(fees: PlanFeeInput[]) {
  return fees.map((f) => ({
    gradeFrom: f.gradeFrom,
    gradeTo: f.gradeTo,
    stageLabel: f.stageLabel || null,
    rateMinor: f.rate,
    rateMaxMinor: f.rateMax ?? null,
    note: f.note || null,
  }));
}

/**
 * The active plans with the fee for one student's class. The class comes from
 * StudentProfile.grade ("Class 8", "8", "classes-6-8"…); a label covering more
 * than one class resolves to its lowest class, and an unknown class returns
 * fee: null so the page can show the full table instead.
 */
export async function plansForStudent(userId: string): Promise<StudentPlansResponse> {
  const [profile, plans] = await Promise.all([
    prisma.studentProfile.findUnique({ where: { userId }, select: { grade: true } }),
    prisma.learningPlan.findMany({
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
        basePlan: { select: { id: true, name: true, features: true } },
        fees: { select: planFeeSelect, orderBy: { gradeFrom: "asc" } },
      },
    }),
  ]);

  const nums = classNumbers(profile?.grade);
  const classNumber = nums.length ? Math.min(...nums) : null;

  return {
    studentClass: profile?.grade ?? null,
    classNumber,
    plans: plans.map((p) => ({ ...p, fee: feeForClass(p.fees, classNumber) })),
  };
}
