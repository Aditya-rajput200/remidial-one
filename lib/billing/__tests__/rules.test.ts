import { describe, expect, it } from "vitest";
import {
  canTransition,
  channelKey,
  decideConsumption,
  istDateKey,
  istDaysBetween,
  lowCreditReminder,
  paymentDueReminder,
  pickLot,
  renewalReminder,
  type LotCandidate,
} from "../rules";
import { DEFAULT_BILLING_POLICY } from "../policy";

const rem = DEFAULT_BILLING_POLICY.reminders;
// 2026-12-10 09:00 IST
const NOW = new Date("2026-12-10T03:30:00Z");
const istMidnightPlus = (days: number, hour = 10) => new Date(Date.parse("2026-12-10T00:00:00+05:30") + days * 86_400_000 + hour * 3_600_000);

describe("IST calendar", () => {
  it("uses Asia/Kolkata dates, not UTC", () => {
    // 20:00 UTC on the 9th is already 01:30 on the 10th in India.
    expect(istDateKey(new Date("2026-12-09T20:00:00Z"))).toBe("2026-12-10");
    expect(istDaysBetween(new Date("2026-12-09T20:00:00Z"), new Date("2026-12-10T17:00:00Z"))).toBe(0);
  });
});

describe("credit consumption rules", () => {
  const deduct = { noShowPolicy: "DEDUCT" as const, noShowTeacherPaid: true };
  const keep = { noShowPolicy: "NO_DEDUCT" as const, noShowTeacherPaid: true };
  it("scheduled, rescheduled and cancelled classes never deduct", () => {
    for (const s of ["PENDING", "CONFIRMED", "RESCHEDULED", "CANCELLED"]) expect(decideConsumption(s, deduct).consume).toBe(false);
  });
  it("completed deducts 1 and pays the teacher", () => {
    expect(decideConsumption("COMPLETED", keep)).toEqual({ consume: true, teacherPaid: true, type: "CLASS_COMPLETED" });
  });
  it("no-show follows admin policy", () => {
    expect(decideConsumption("NO_SHOW", deduct)).toMatchObject({ consume: true, type: "CLASS_NO_SHOW" });
    expect(decideConsumption("NO_SHOW", keep).consume).toBe(false);
    expect(decideConsumption("NO_SHOW", { noShowPolicy: "DEDUCT", noShowTeacherPaid: false }).teacherPaid).toBe(false);
  });
});

describe("lot allocation (earliest-expiring first)", () => {
  const lot = (id: string, o: Partial<LotCandidate> = {}): LotCandidate => ({
    id,
    status: "ACTIVE",
    balance: 3,
    validUntil: null,
    subjectIds: [],
    createdAt: new Date("2026-11-01"),
    ...o,
  });
  const at = new Date("2026-12-10");
  it("prefers the soonest expiry", () => {
    const picked = pickLot([lot("late", { validUntil: new Date("2027-02-01") }), lot("soon", { validUntil: new Date("2026-12-20") }), lot("never")], { subjectId: "m", at });
    expect(picked?.id).toBe("soon");
  });
  it("skips empty, expired, unpaid and wrong-subject lots", () => {
    const picked = pickLot(
      [
        lot("empty", { balance: 0 }),
        lot("expired", { validUntil: new Date("2026-12-01") }),
        lot("unpaid", { status: "AWAITING_PAYMENT" }),
        lot("physics", { subjectIds: ["p"] }),
        lot("ok", { subjectIds: ["m"] }),
      ],
      { subjectId: "m", at },
    );
    expect(picked?.id).toBe("ok");
  });
  it("keeps the lot the class was scheduled against when it still has credit", () => {
    expect(pickLot([lot("a", { validUntil: new Date("2026-12-15") }), lot("b")], { subjectId: "m", at, preferredLotId: "b" })?.id).toBe("b");
  });
  it("returns null when nothing covers the class (insufficient credits)", () => {
    expect(pickLot([lot("x", { balance: 0 })], { subjectId: "m", at })).toBeNull();
  });
});

describe("low-credit reminders", () => {
  const base = { studentId: "s1", newestLotId: "lot9", thresholds: rem.lowCreditThresholds };
  it("fires at 5, 2, 1 and 0 with distinct keys", () => {
    const keys = [5, 2, 1, 0].map((available) => lowCreditReminder({ ...base, available })!);
    expect(keys.map((k) => k.kind)).toEqual(["LOW_CREDIT", "LOW_CREDIT", "LOW_CREDIT_URGENT", "PACKAGE_EXHAUSTED"]);
    expect(new Set(keys.map((k) => k.dedupeKey)).size).toBe(4);
    expect(keys[2].priority).toBe("high");
  });
  it("does not fire between thresholds", () => {
    expect(lowCreditReminder({ ...base, available: 4 })).toBeNull();
    expect(lowCreditReminder({ ...base, available: 3 })).toBeNull();
  });
  it("is stable for the same state (duplicate prevention) and resets with a new lot", () => {
    const a = lowCreditReminder({ ...base, available: 2 })!.dedupeKey;
    expect(lowCreditReminder({ ...base, available: 2 })!.dedupeKey).toBe(a);
    expect(lowCreditReminder({ ...base, newestLotId: "lot10", available: 2 })!.dedupeKey).not.toBe(a);
  });
  it("per-channel keys differ by channel and recipient", () => {
    expect(channelKey("low:s1:l:2", "EMAIL", "u1")).not.toBe(channelKey("low:s1:l:2", "IN_APP", "u1"));
  });
});

describe("weekly / monthly renewal reminders", () => {
  it("weekly: one day before and on the due date", () => {
    expect(renewalReminder({ lotId: "w", cycle: "WEEKLY", periodEnd: istMidnightPlus(1), now: NOW, policy: rem })?.dedupeKey).toBe("renew:w:d1");
    expect(renewalReminder({ lotId: "w", cycle: "WEEKLY", periodEnd: istMidnightPlus(0, 23), now: NOW, policy: rem })?.kind).toBe("RENEWAL_DUE_TODAY");
    expect(renewalReminder({ lotId: "w", cycle: "WEEKLY", periodEnd: istMidnightPlus(2), now: NOW, policy: rem })).toBeNull();
  });
  it("monthly: five days, two days and on the day", () => {
    const fired = [6, 5, 4, 3, 2, 1, 0].map((d) => renewalReminder({ lotId: "m", cycle: "MONTHLY", periodEnd: istMidnightPlus(d), now: NOW, policy: rem })?.dedupeKey ?? null);
    expect(fired).toEqual([null, "renew:m:d5", null, null, "renew:m:d2", null, "renew:m:d0"]);
  });
  it("overdue: every N days up to the configured maximum", () => {
    const at = (d: number) => renewalReminder({ lotId: "m", cycle: "MONTHLY", periodEnd: istMidnightPlus(-d), now: NOW, policy: rem })?.dedupeKey ?? null;
    expect([1, 3, 6, 9, 12].map(at)).toEqual([null, "renew:m:overdue1", "renew:m:overdue2", "renew:m:overdue3", null]);
  });
  it("prepaid and single-class lots don't get renewal reminders", () => {
    expect(renewalReminder({ lotId: "p", cycle: "PREPAID", periodEnd: istMidnightPlus(0), now: NOW, policy: rem })).toBeNull();
  });
});

describe("payment-due reminders", () => {
  it("day before, on the day, then overdue", () => {
    expect(paymentDueReminder({ lotId: "l", dueDate: istMidnightPlus(1), now: NOW, policy: rem })?.kind).toBe("PAYMENT_DUE_SOON");
    expect(paymentDueReminder({ lotId: "l", dueDate: istMidnightPlus(0), now: NOW, policy: rem })?.kind).toBe("PAYMENT_DUE_TODAY");
    expect(paymentDueReminder({ lotId: "l", dueDate: istMidnightPlus(-3), now: NOW, policy: rem })?.kind).toBe("PAYMENT_OVERDUE");
  });
});

describe("payment state machine (out-of-order webhooks)", () => {
  it("a late failure never undoes a capture", () => {
    expect(canTransition("PAID", "FAILED")).toBe(false);
    expect(canTransition("PAID", "EXPIRED")).toBe(false);
  });
  it("a capture may follow a failed attempt on the same order", () => {
    expect(canTransition("FAILED", "PAID")).toBe(true);
    expect(canTransition("AUTHORIZED", "PAID")).toBe(true);
  });
  it("refunds only after capture, and never backwards", () => {
    expect(canTransition("CREATED", "REFUNDED")).toBe(false);
    expect(canTransition("PAID", "PARTIALLY_REFUNDED")).toBe(true);
    expect(canTransition("PARTIALLY_REFUNDED", "REFUNDED")).toBe(true);
    expect(canTransition("REFUNDED", "PARTIALLY_REFUNDED")).toBe(false);
  });
  it("a duplicate event is not a transition", () => {
    expect(canTransition("PAID", "PAID")).toBe(false);
  });
});
