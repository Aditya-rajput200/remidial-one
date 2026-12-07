import type { Role } from "@/lib/generated/prisma/enums";

/**
 * Canonical catalog of fine-grained permission keys. This is the source of
 * truth seeded into the `Permission` table by prisma/seed.ts — add new keys
 * here first, then re-run the seed.
 *
 * Ownership-scoped access (a student reading their own sessions, a mentor
 * reading their own students) is NOT modeled as a permission — it's checked
 * directly against resource ownership in the service layer. Permissions here
 * model elevated/cross-user capabilities, which is why STUDENT/MENTOR/PARENT
 * hold no permissions by default (see DEFAULT_ROLE_PERMISSIONS below).
 */
export const PERMISSIONS = {
  "users.read": "View any user account",
  "users.create": "Create user accounts",
  "users.update": "Edit any user account",
  "users.delete": "Delete/disable any user account",
  "roles.manage": "Change a user's role or permission grants",

  "students.read": "View any student's profile and records",
  "students.manage": "Suspend, reactivate, or edit any student",
  "students.onboard": "Onboard a student — create the profile, subject requirements, and parent link",
  "students.assign": "Assign a counsellor or a teacher to a student",

  "mentors.read": "View any mentor's profile and records",
  "mentors.approve": "Approve or reject mentor applications",
  "mentors.suspend": "Suspend or reactivate a mentor",

  "leads.read": "View student/parent leads, their counselling history and demos",
  "leads.manage": "Create, assign, update, transfer and convert student/parent leads",
  "demos.manage": "Book, reschedule, cancel and complete demo classes for leads",

  "teacher_leads.read": "View the teacher lead funnel",
  "teacher_leads.manage": "Create, assign, update, log activity on, and convert teacher leads",
  "teacher_onboarding.read": "View teacher onboarding pipelines, documents, counseling, demo, and technical assessment records",
  "teacher_onboarding.manage": "Schedule/record counseling, demo, and technical assessment; move onboarding stages",
  "teacher_onboarding.verify": "Finalize a teacher application — approve, reject, send back for correction, or request more information",

  "bookings.read": "View any booking",
  "bookings.manage": "Cancel, reschedule, or modify any booking",
  "classes.schedule": "Schedule, reschedule, or cancel a student's classes",

  "meetings.read": "View meeting/session metadata",
  "meetings.join": "Join a meeting as the assigned participant",
  "meetings.join_any": "Join any live meeting as an observer/moderator",
  "meetings.moderate": "Mute/remove participants, send moderation messages",
  "meetings.end": "Forcibly end a live meeting",

  "recordings.read": "View/play any recording",
  "recordings.delete": "Delete a recording",

  "whiteboard.moderate_any": "Lock/unlock, clear, or override student permissions on any session's whiteboard",

  "attendance.read": "View attendance records",
  "attendance.correct": "Modify an attendance record (requires reason)",

  "assessments.read": "View any assessment, attempt, or assessment analytics",
  "assessments.moderate": "Override marks, force-publish results, or archive any assessment",

  "curriculum.manage": "Manage boards, academic years and syllabi (chapters, topics, learning objectives, prerequisites) and publish syllabus versions",

  "questions.review": "Review question-bank submissions written by others — approve them for use in generated assessments, or send them back with changes",

  "resources.manage": "Approve, hide, delete, or categorize resources",

  "packages.manage": "Create learning packages and assign them to students",
  "payments.read": "View transactions, invoices, and refunds",
  "payments.request": "Send a payment request to a parent for an assigned package",
  "payments.refund": "Issue a refund",
  // Fee & class-credit system (docs/fee-payment-system.md)
  "fees.manage": "Create and edit fee plans, discounts, promo codes, revenue-share rates and billing policy",
  "wallet.adjust": "Manually credit or debit a student's class credits, or extend a package's validity",
  "billing.reconcile": "View and run financial reconciliation, the billing ledger and teacher earnings",

  "notifications.send": "Send platform notifications to users",

  "support.read": "View support tickets",
  "support.manage": "Respond to and resolve support tickets",

  "cms.read": "View CMS drafts",
  "cms.update": "Edit CMS content",
  "cms.publish": "Publish CMS content to production",

  "audit.read": "View audit logs",

  "analytics.read": "View website visitor analytics (traffic, sources, pages, devices, UX metrics)",

  // Business analytics, finance & profitability (docs/business-finance-analytics.md)
  "finance.read": "View business analytics, revenue, expenses, profitability and finance reports (no salary detail)",
  "finance.manage": "Record and edit expenses, budgets, departments and finance settings (profit target, policies)",
  "finance.close": "Close and reopen a financial month (period lock)",
  "payroll.read": "View employee salary records and payroll",
  "payroll.manage": "Add employees, generate payroll and record salary payments",
  "payouts.manage": "Create, approve and mark teacher payouts as paid",
  "marketing.read": "View marketing campaigns, spend, attribution, CAC and ROI",
  "marketing.manage": "Create campaigns, enter campaign metrics and attribute leads to campaigns",
  "reports.export": "Download finance reports (CSV, Excel, PDF)",

  "settings.manage": "Change platform settings and feature flags",

  // Communication: templates, bulk email, automations (docs/communication-system.md)
  "communication.read": "View email/WhatsApp templates, campaigns, automations and email analytics",
  "communication.templates": "Create, edit, activate and delete email and WhatsApp templates; submit WhatsApp templates to Meta",
  "communication.campaigns": "Create, schedule, launch, pause and duplicate email campaigns for any audience; manage the suppression list",
  "communication.leads": "Create and launch email campaigns for the Leads audience only",
  "communication.automations": "Create, edit, pause, resume and delete automated email sequences",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

const ADMIN_BASELINE: PermissionKey[] = [
  "users.read",
  "leads.read",
  "leads.manage",
  "demos.manage",
  "students.read",
  "students.manage",
  "mentors.read",
  "mentors.approve",
  "teacher_leads.read",
  "teacher_leads.manage",
  "teacher_onboarding.read",
  "teacher_onboarding.manage",
  "students.onboard",
  "students.assign",
  "bookings.read",
  "bookings.manage",
  "classes.schedule",
  "meetings.read",
  "recordings.read",
  "attendance.read",
  "attendance.correct",
  "assessments.read",
  "resources.manage",
  "packages.manage",
  "payments.read",
  "payments.request",
  "fees.manage",
  "billing.reconcile",
  "notifications.send",
  "support.read",
  "support.manage",
  "cms.read",
  "cms.update",
  "audit.read",
  "analytics.read",
  "communication.read",
  "communication.templates",
  "communication.campaigns",
  "communication.leads",
  "communication.automations",
];

/**
 * Default grants per role, seeded into RolePermission. Sensitive,
 * hard-to-reverse capabilities (payments.refund, recordings.delete,
 * meetings.join_any/end, users.delete, roles.manage, settings.manage,
 * cms.publish, whiteboard.moderate_any, teacher_onboarding.verify) are
 * intentionally withheld from ADMIN by default per the project's "no
 * unrestricted admin access automatically" rule — grant them per-user via
 * UserPermission when a specific admin needs them. teacher_onboarding.verify
 * (final approve/reject of a teacher) is SUPER_ADMIN-only by default.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<Role, PermissionKey[]> = {
  STUDENT: [],
  MENTOR: [],
  PARENT: [],
  // Guest blog writers hold no RBAC keys: what they can do is decided by an
  // APPROVED WriterProfile (lib/writers/auth.ts), scoped to their own posts.
  WRITER: [],
  ADMIN: ADMIN_BASELINE,
  SUPER_ADMIN: ALL_PERMISSION_KEYS,
  // curriculum.manage: the content team owns the Class 3–12 syllabus layer
  // (docs/class-3-12-assessment-ecosystem.md). Not in ADMIN_BASELINE — grant
  // per user if an admin needs it; SUPER_ADMIN has it via ALL_PERMISSION_KEYS.
  CONTENT_MANAGER: ["cms.read", "cms.update", "cms.publish", "resources.manage", "analytics.read", "curriculum.manage", "questions.review"],
  SUPPORT_AGENT: ["users.read", "students.read", "mentors.read", "support.read", "support.manage", "leads.read"],
  // billing.reconcile: read the ledger/earnings and run reconciliation. Not
  // fees.manage (pricing) or wallet.adjust — finance views, it doesn't reprice.
  FINANCE_MANAGER: [
    "payments.read",
    "students.read",
    "bookings.read",
    "billing.reconcile",
    // Business & Finance (2026-12-03). finance.close stays SUPER_ADMIN-only by
    // default: closing/reopening a month is grant-per-user.
    "finance.read",
    "finance.manage",
    "payroll.read",
    "payroll.manage",
    "payouts.manage",
    "marketing.read",
    "marketing.manage",
    "reports.export",
  ],
  MODERATOR: ["meetings.read", "meetings.join_any", "meetings.moderate", "recordings.read", "whiteboard.moderate_any"],
  // Early lead funnel + student-side counseling only. No teacher_onboarding.*
  // (documents/evaluations/assignment stay hidden from counselors until an
  // explicit per-user grant), matching Module 5's business rule.
  // Student-side coordination is the counsellor's job: onboard, assign,
  // schedule, and chase payment. Deliberately NOT payments.refund (they must
  // not be able to reverse a verified transaction) and still no
  // teacher_onboarding.* — see the Role enum comment in schema.prisma.
  COUNSELOR: [
    "leads.read",
    "leads.manage",
    "demos.manage",
    "teacher_leads.read",
    "teacher_leads.manage",
    "students.read",
    "students.onboard",
    "students.assign",
    "bookings.read",
    "classes.schedule",
    "attendance.read",
    "packages.manage",
    "payments.read",
    "payments.request",
    "support.read",
    // Lead communication only: Leads-audience campaigns, no templates,
    // other audiences or automations unless granted per user.
    "communication.read",
    "communication.leads",
  ],
};
