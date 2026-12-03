// Client-safe lead-funnel constants and rules (no server-only imports), shared
// by the stage engine in lib/leads/service.ts and the admin lead pages.

export const LEAD_STAGES = [
  "NEW_INQUIRY",
  "ASSIGNED",
  "CONTACTED",
  "COUNSELLING",
  "REQUIREMENTS_COLLECTED",
  "EBOOK_DOWNLOADED",
  "DEMO_REQUESTED",
  "DEMO_PAYMENT_PENDING",
  "DEMO_PAID",
  "DEMO_BOOKED",
  "DEMO_COMPLETED",
  "PACKAGE_SELECTED",
  "PAYMENT_PENDING",
  "CONVERTED",
  "LOST",
] as const;

export type LeadStageKey = (typeof LEAD_STAGES)[number];

export const LEAD_STAGE_LABEL: Record<LeadStageKey, string> = {
  NEW_INQUIRY: "New inquiry",
  ASSIGNED: "Assigned to counsellor",
  CONTACTED: "Contacted",
  COUNSELLING: "Counselling in progress",
  REQUIREMENTS_COLLECTED: "Requirements collected",
  EBOOK_DOWNLOADED: "E-book downloaded",
  DEMO_REQUESTED: "Demo requested",
  DEMO_PAYMENT_PENDING: "Demo payment pending",
  DEMO_PAID: "Paid demo · awaiting counsellor",
  DEMO_BOOKED: "Demo scheduled",
  DEMO_COMPLETED: "Demo completed",
  PACKAGE_SELECTED: "Package selected",
  PAYMENT_PENDING: "Payment pending",
  CONVERTED: "Converted to student",
  LOST: "Lost / not interested",
};

/** Terminal stages: automatic events never move a lead out of these. */
export const TERMINAL_STAGES: readonly LeadStageKey[] = ["CONVERTED", "LOST"];

export function stageIndex(stage: LeadStageKey): number {
  return LEAD_STAGES.indexOf(stage);
}

/**
 * Whether an automatic event may move a lead from `current` to `next`.
 * Automatic moves only go forward and never leave a terminal stage, so
 * logging a call on a converted lead can't drag it back to "Contacted".
 * They also never reach LOST or CONVERTED: losing a lead is always a human
 * decision (the brief: an overdue follow-up must not mark a lead lost), and
 * conversion happens only through the conversion service.
 */
export function canAutoAdvance(current: LeadStageKey, next: LeadStageKey): boolean {
  if (TERMINAL_STAGES.includes(current)) return false;
  if (next === "LOST" || next === "CONVERTED") return false;
  return stageIndex(next) > stageIndex(current);
}

/** The legacy LeadStatus kept in sync for older screens and filters. */
export function legacyStatusFor(stage: LeadStageKey): "NEW" | "CONTACTED" | "SCHEDULED" | "CLOSED" {
  switch (stage) {
    case "NEW_INQUIRY":
    case "ASSIGNED":
      return "NEW";
    case "CONTACTED":
    case "COUNSELLING":
    case "REQUIREMENTS_COLLECTED":
    case "EBOOK_DOWNLOADED":
    case "DEMO_REQUESTED":
    case "DEMO_PAYMENT_PENDING":
      return "CONTACTED";
    case "DEMO_PAID":
    case "DEMO_BOOKED":
    case "DEMO_COMPLETED":
    case "PACKAGE_SELECTED":
    case "PAYMENT_PENDING":
      return "SCHEDULED";
    case "CONVERTED":
    case "LOST":
      return "CLOSED";
  }
}

/** The funnel shown as a progress bar: the linear path, without LOST. */
export const FUNNEL_PATH: readonly LeadStageKey[] = LEAD_STAGES.filter((s) => s !== "LOST");

export const LEAD_TYPE_LABEL = { PARENT: "Parent", STUDENT: "Student", TEACHER: "Teacher", OTHER: "Other" } as const;
export const PRIORITY_LABEL = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" } as const;
export const RESIDENCY_LABEL = { INDIA: "India", NRI: "NRI", INTERNATIONAL: "International" } as const;

export const ACTIVITY_OUTCOME_LABEL = {
  CALL_NO_ANSWER: "Call — no answer",
  CALL_CONNECTED: "Call — connected",
  EMAILED: "Emailed",
  WHATSAPP_SENT: "WhatsApp sent",
  SCHEDULED_CALL: "Counselling call scheduled",
  NOT_INTERESTED: "Not interested",
  CONVERTED: "Converted",
  OTHER: "Note",
} as const;

export type ActivityOutcomeKey = keyof typeof ACTIVITY_OUTCOME_LABEL;

/** Which stage an activity outcome implies, if any (applied via canAutoAdvance). */
export function stageForOutcome(outcome: ActivityOutcomeKey): LeadStageKey | null {
  switch (outcome) {
    case "CALL_CONNECTED":
    case "EMAILED":
    case "WHATSAPP_SENT":
      return "CONTACTED";
    case "SCHEDULED_CALL":
      return "COUNSELLING";
    default:
      return null;
  }
}

/** "L-00042" */
export function formatLeadNumber(n: number): string {
  return `L-${String(n).padStart(5, "0")}`;
}

/** Normalizes a phone for duplicate matching: digits only, last 10. */
export function phoneKey(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.slice(-10);
}
