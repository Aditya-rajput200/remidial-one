// Client-safe constants for owner alert emails (the server side lives in
// ./ownerAlerts.ts, which is server-only). Shared by the settings API and the
// /admin/settings page so both agree on the event list and the defaults.

export const OWNER_ALERT_EVENTS = [
  {
    key: "STUDENT_LEAD",
    label: "New student / parent lead",
    description: "Book-counselling form and the enquiry forms on tuition pages.",
    defaultOn: true,
  },
  {
    key: "TEACHER_LEAD",
    label: "New teacher lead",
    description: "Teach-with-us applications and contact-form messages from prospective teachers.",
    defaultOn: true,
  },
  {
    key: "CONTACT_MESSAGE",
    label: "New contact-form message",
    description: "General messages from the Contact page.",
    defaultOn: true,
  },
  {
    key: "TEACHER_APPLICATION",
    label: "Teacher application submitted",
    description: "A teacher finished and submitted their onboarding form.",
    defaultOn: true,
  },
  {
    key: "NEW_SIGNUP",
    label: "New account sign-up",
    description: "A student, parent or teacher created an account on the website.",
    defaultOn: true,
  },
  {
    key: "PAYMENT_RECEIVED",
    label: "Payment received",
    description: "A parent paid for a package (confirmed by Razorpay).",
    defaultOn: true,
  },
  {
    key: "STUDENT_QUERY",
    label: "Student query raised",
    description: "A student or parent raised a support query from their dashboard.",
    defaultOn: false,
  },
] as const;

export type OwnerAlertEvent = (typeof OWNER_ALERT_EVENTS)[number]["key"];

export const OWNER_ALERT_EVENT_KEYS = OWNER_ALERT_EVENTS.map((e) => e.key) as OwnerAlertEvent[];

export type OwnerAlertSettings = {
  recipients: string[];
  events: Record<OwnerAlertEvent, boolean>;
};

export const MAX_OWNER_ALERT_RECIPIENTS = 10;

export function defaultOwnerAlertEvents(): Record<OwnerAlertEvent, boolean> {
  return Object.fromEntries(OWNER_ALERT_EVENTS.map((e) => [e.key, e.defaultOn])) as Record<OwnerAlertEvent, boolean>;
}
