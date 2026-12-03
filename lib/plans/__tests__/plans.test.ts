import { describe, expect, it } from "vitest";
import { classGroupLabel, feeForClass, formatRate, premiumPercent } from "@/lib/plans/shared";
import { createPlanSchema, updatePlanSchema } from "@/lib/validation/learningPlans";
import { classNumbers } from "@/lib/matching/classes";

// The brochure's fee table (paise).
const planA = [
  { gradeFrom: 3, gradeTo: 5, rateMinor: 50000, rateMaxMinor: null, currency: "INR" },
  { gradeFrom: 6, gradeTo: 8, rateMinor: 70000, rateMaxMinor: null, currency: "INR" },
  { gradeFrom: 9, gradeTo: 10, rateMinor: 80000, rateMaxMinor: null, currency: "INR" },
  { gradeFrom: 11, gradeTo: 12, rateMinor: 90000, rateMaxMinor: 120000, currency: "INR" },
];
const planAPlus = [
  { gradeFrom: 6, gradeTo: 8, rateMinor: 84000, rateMaxMinor: null, currency: "INR" },
  { gradeFrom: 11, gradeTo: 12, rateMinor: 108000, rateMaxMinor: 144000, currency: "INR" },
];

describe("learning plan fees", () => {
  it("picks the class group that covers the student's class", () => {
    expect(feeForClass(planA, 7)?.rateMinor).toBe(70000);
    expect(feeForClass(planA, 3)?.rateMinor).toBe(50000);
    expect(feeForClass(planA, 12)?.rateMaxMinor).toBe(120000);
    expect(feeForClass(planA, 2)).toBeNull();
    expect(feeForClass(planA, null)).toBeNull();
  });

  it("resolves StudentProfile.grade labels to a class number", () => {
    expect(classNumbers("Class 7")).toEqual([7]);
    expect(classNumbers("10")).toEqual([10]);
    expect(Math.min(...classNumbers("classes-6-8"))).toBe(6);
  });

  it("formats single rates and ranges", () => {
    expect(formatRate(planA[1])).toBe("₹700");
    expect(formatRate(planA[3])).toBe("₹900–₹1,200");
    expect(classGroupLabel(planA[0])).toBe("Classes 3–5");
    expect(classGroupLabel({ gradeFrom: 9, gradeTo: 9 })).toBe("Class 9");
  });

  it("shows Plan A+ as a 20% premium over Plan A", () => {
    expect(premiumPercent(planAPlus[0], feeForClass(planA, 7))).toBe(20);
    expect(premiumPercent(planAPlus[1], feeForClass(planA, 11))).toBe(20);
    expect(premiumPercent(planAPlus[0], null)).toBeNull();
  });
});

describe("plan validation", () => {
  const base = { code: "plan-b", name: "Plan B", tagline: "T", description: "D" };

  it("converts rupees to paise", () => {
    const parsed = createPlanSchema.parse({ ...base, fees: [{ gradeFrom: 3, gradeTo: 5, rate: 500 }] });
    expect(parsed.fees[0].rate).toBe(50000);
  });

  it("rejects overlapping class groups and inverted ranges", () => {
    expect(() =>
      updatePlanSchema.parse({ fees: [{ gradeFrom: 3, gradeTo: 6, rate: 500 }, { gradeFrom: 6, gradeTo: 8, rate: 700 }] }),
    ).toThrow();
    expect(() => updatePlanSchema.parse({ fees: [{ gradeFrom: 8, gradeTo: 6, rate: 700 }] })).toThrow();
    expect(() => updatePlanSchema.parse({ fees: [{ gradeFrom: 11, gradeTo: 12, rate: 900, rateMax: 800 }] })).toThrow();
  });

  it("rejects a bad code", () => {
    expect(() => createPlanSchema.parse({ ...base, code: "Plan B" })).toThrow();
  });
});
