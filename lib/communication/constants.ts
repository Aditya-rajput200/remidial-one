/**
 * Client-safe labels and catalogs for the Communication module
 * (docs/communication-system.md).
 */

export type CommAudienceKey = "LEADS" | "STUDENTS" | "TEACHERS" | "ONBOARDED_TEACHERS";

export const AUDIENCES: { key: CommAudienceKey; label: string; description: string }[] = [
  { key: "LEADS", label: "Leads", description: "Student/parent enquiries in the lead pipeline (not archived)." },
  { key: "STUDENTS", label: "Existing Students", description: "Onboarded students — email the student, their linked parents, or both." },
  { key: "TEACHERS", label: "Teachers", description: "Teacher leads and applicants who are not onboarded yet." },
  { key: "ONBOARDED_TEACHERS", label: "Onboarded Teachers", description: "Teachers who completed onboarding (active or suspended)." },
];

export const AUDIENCE_LABEL: Record<CommAudienceKey, string> = Object.fromEntries(AUDIENCES.map((a) => [a.key, a.label])) as Record<
  CommAudienceKey,
  string
>;

export type ContactType = "LEAD" | "STUDENT" | "PARENT" | "TEACHER_LEAD" | "TEACHER";

export const EMAIL_TEMPLATE_CATEGORIES = [
  "Welcome",
  "Follow-up",
  "Demo",
  "Fees & payments",
  "Class updates",
  "Progress",
  "Onboarding",
  "Announcement",
  "Newsletter",
  "Other",
] as const;

export const WHATSAPP_CATEGORIES = [
  { key: "UTILITY", label: "Utility", hint: "Updates about an existing transaction or account (class reminders, fee due)." },
  { key: "MARKETING", label: "Marketing", hint: "Promotions, offers, re-engagement." },
  { key: "AUTHENTICATION", label: "Authentication", hint: "One-time passcodes only." },
] as const;

export const WHATSAPP_RECIPIENT_TYPES = [
  { key: "STUDENTS", label: "Students" },
  { key: "TEACHERS", label: "Teachers" },
  { key: "LEADS", label: "Leads" },
  { key: "TEACHER_LEADS", label: "Teacher leads" },
  { key: "TEACHER_ONBOARDING", label: "Teacher onboarding" },
] as const;

export const WHATSAPP_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "en_US", label: "English (US)" },
  { code: "en_GB", label: "English (UK)" },
  { code: "hi", label: "Hindi" },
  { code: "mr", label: "Marathi" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "kn", label: "Kannada" },
  { code: "bn", label: "Bengali" },
  { code: "gu", label: "Gujarati" },
] as const;

export const TEMPLATE_STATUS_LABEL = { DRAFT: "Draft", ACTIVE: "Active", INACTIVE: "Inactive" } as const;

export const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  PAUSED: "Paused",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export const EXCLUSION_LABEL: Record<string, string> = {
  NO_EMAIL: "No email address",
  INVALID_EMAIL: "Invalid email address",
  UNSUBSCRIBED: "Unsubscribed",
  SUPPRESSED: "Bounced / complained / suppressed",
  NO_CONSENT: "No marketing consent",
  DUPLICATE: "Duplicate address",
  MISSING_VARIABLES: "Missing personalisation data",
};

export type TriggerKey =
  | "CONTACT_CREATED"
  | "STATUS_CHANGED"
  | "DEMO_BOOKED"
  | "STUDENT_ENROLLED"
  | "TEACHER_REGISTERED"
  | "TEACHER_ONBOARDED"
  | "PAYMENT_PENDING"
  | "PACKAGE_RENEWAL_APPROACHING";

export const TRIGGERS: { key: TriggerKey; label: string; description: string; audiences: CommAudienceKey[] }[] = [
  { key: "CONTACT_CREATED", label: "Contact created", description: "A new lead, enrolled student or teacher appears.", audiences: ["LEADS", "STUDENTS", "TEACHERS", "ONBOARDED_TEACHERS"] },
  { key: "STATUS_CHANGED", label: "Status changed", description: "A lead's stage or a teacher's status changes (optionally to a specific value).", audiences: ["LEADS", "TEACHERS"] },
  { key: "DEMO_BOOKED", label: "Demo booked", description: "A demo class is scheduled for a lead.", audiences: ["LEADS"] },
  { key: "STUDENT_ENROLLED", label: "Student enrolled", description: "A student finishes onboarding.", audiences: ["STUDENTS"] },
  { key: "TEACHER_REGISTERED", label: "Teacher registered", description: "A teacher lead or applicant is added.", audiences: ["TEACHERS"] },
  { key: "TEACHER_ONBOARDED", label: "Teacher onboarded", description: "A teacher completes onboarding.", audiences: ["ONBOARDED_TEACHERS"] },
  { key: "PAYMENT_PENDING", label: "Payment pending", description: "A package is awaiting payment.", audiences: ["STUDENTS"] },
  { key: "PACKAGE_RENEWAL_APPROACHING", label: "Package renewal approaching", description: "An active package expires within N days.", audiences: ["STUDENTS"] },
];

export const TRIGGER_LABEL: Record<string, string> = Object.fromEntries(TRIGGERS.map((t) => [t.key, t.label]));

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

export const TEACHER_LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "FORM_SENT",
  "FORM_SUBMITTED",
  "DOCUMENTS_PENDING",
  "UNDER_REVIEW",
  "COUNSELING_PENDING",
  "COUNSELING_COMPLETED",
  "DEMO_PENDING",
  "DEMO_COMPLETED",
  "ASSESSMENT_PENDING",
  "ASSESSMENT_COMPLETED",
  "VERIFICATION_PENDING",
  "APPROVED",
  "REJECTED",
  "ONBOARDED",
  "INACTIVE",
] as const;

export const MENTOR_STATUSES = ["APPLICATION", "UNDER_REVIEW", "NEEDS_CORRECTION", "VERIFIED", "ACTIVE", "SUSPENDED", "REJECTED"] as const;

/** "DEMO_BOOKED" → "Demo booked". */
export function humanize(value: string | null | undefined): string {
  if (!value) return "";
  const s = value.replace(/[_-]+/g, " ").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
] as const;
