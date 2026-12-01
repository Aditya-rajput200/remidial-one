import { describe, expect, it } from "vitest";
import { canAutoAdvance, legacyStatusFor, stageForOutcome, phoneKey, formatLeadNumber, LEAD_STAGES } from "@/lib/leads/stages";
import { parseSlot, formatSlot, buildSlot, isValidSlot } from "@/lib/matching/slots";
import { classNumbers, teachesClass, classLabel } from "@/lib/matching/classes";
import { zonedInstant, zonedParts } from "@/lib/time/platform";

describe("lead stage rules", () => {
  it("auto-advances forward only", () => {
    expect(canAutoAdvance("NEW_INQUIRY", "CONTACTED")).toBe(true);
    expect(canAutoAdvance("DEMO_BOOKED", "CONTACTED")).toBe(false);
    expect(canAutoAdvance("CONTACTED", "CONTACTED")).toBe(false);
  });
  it("never auto-moves out of a terminal stage", () => {
    expect(canAutoAdvance("CONVERTED", "DEMO_COMPLETED")).toBe(false);
    expect(canAutoAdvance("LOST", "CONTACTED")).toBe(false);
  });
  it("never automatically marks a lead lost or converted", () => {
    expect(canAutoAdvance("NEW_INQUIRY", "LOST")).toBe(false);
    expect(canAutoAdvance("PAYMENT_PENDING", "CONVERTED")).toBe(false);
  });
  it("booking a demo does not imply completion", () => {
    // DEMO_BOOKED sits before DEMO_COMPLETED; only completing moves it on.
    expect(LEAD_STAGES.indexOf("DEMO_BOOKED")).toBeLessThan(LEAD_STAGES.indexOf("DEMO_COMPLETED"));
  });
  it("maps every stage onto a legacy status", () => {
    for (const s of LEAD_STAGES) expect(["NEW", "CONTACTED", "SCHEDULED", "CLOSED"]).toContain(legacyStatusFor(s));
    expect(legacyStatusFor("LOST")).toBe("CLOSED");
    expect(legacyStatusFor("DEMO_BOOKED")).toBe("SCHEDULED");
  });
  it("only real contact outcomes imply Contacted", () => {
    expect(stageForOutcome("CALL_CONNECTED")).toBe("CONTACTED");
    expect(stageForOutcome("CALL_NO_ANSWER")).toBeNull();
    expect(stageForOutcome("NOT_INTERESTED")).toBeNull();
    expect(stageForOutcome("SCHEDULED_CALL")).toBe("COUNSELLING");
  });
  it("normalises phones for duplicate matching", () => {
    expect(phoneKey("+91 98765-43210")).toBe("9876543210");
    expect(phoneKey("098765 43210")).toBe("9876543210");
    expect(phoneKey("12")).toBeNull();
    expect(formatLeadNumber(42)).toBe("L-00042");
  });
});

describe("preferred slots", () => {
  it("parses any-day and weekday slots", () => {
    expect(parseSlot("17:00-18:00")).toMatchObject({ dayOfWeek: null, startMinutes: 1020, endMinutes: 1080 });
    expect(parseSlot("Mon 19:30-20:30")).toMatchObject({ dayOfWeek: 1, startMinutes: 1170 });
  });
  it("rejects malformed or inverted slots", () => {
    expect(isValidSlot("5pm-6pm")).toBe(false);
    expect(isValidSlot("18:00-17:00")).toBe(false);
    expect(isValidSlot("Funday 17:00-18:00")).toBe(false);
  });
  it("builds and formats one-hour slots", () => {
    expect(buildSlot("Tue", 17)).toBe("Tue 17:00-18:00");
    expect(formatSlot("17:00-18:00")).toBe("5 PM – 6 PM (any day)");
    expect(formatSlot("not a slot")).toBe("not a slot");
  });
});

describe("class matching", () => {
  it("expands bands and slugs", () => {
    expect(classNumbers("Class 8")).toEqual([8]);
    expect(classNumbers("classes-5-8")).toEqual([5, 6, 7, 8]);
    expect(classNumbers("Classes 9–10")).toEqual([9, 10]);
    expect(classNumbers(null)).toEqual([]);
  });
  it("matches a student class against teacher bands, unknown stays unknown", () => {
    expect(teachesClass("Class 8", ["5–8"])).toBe(true);
    expect(teachesClass("Class 11", ["5–8", "9–10"])).toBe(false);
    expect(teachesClass(null, ["5–8"])).toBeNull();
    expect(teachesClass("Class 8", [])).toBeNull();
  });
  it("prettifies slugs", () => {
    expect(classLabel("classes-11-12")).toBe("Classes 11–12");
    expect(classLabel("Class 6")).toBe("Class 6");
  });
});

describe("zonedInstant", () => {
  it("is the inverse of zonedParts in IST", () => {
    const at = zonedInstant(2026, 12, 1, 17 * 60, "Asia/Kolkata");
    expect(at.toISOString()).toBe("2026-12-01T11:30:00.000Z");
    expect(zonedParts(at, "Asia/Kolkata")).toMatchObject({ hour: 17, minute: 0, day: 1 });
  });
  it("handles a DST zone", () => {
    const at = zonedInstant(2026, 7, 1, 9 * 60, "America/New_York");
    expect(zonedParts(at, "America/New_York")).toMatchObject({ hour: 9, minute: 0 });
  });
});
