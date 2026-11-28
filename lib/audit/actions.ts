/**
 * Audit action names for the student-lifecycle work introduced by the
 * enhancement programme (docs/enhancement-audit-and-plan.md). `AuditLog.action`
 * is a plain string and the pre-existing call sites pass literals, so this is
 * a catalog for the new families rather than a retrofit of the whole app —
 * it keeps the names that analytics and the audit viewer group on from
 * drifting apart across routes.
 *
 * Add to this when a phase introduces an action; don't rename an existing
 * value, because historical rows keep the old string.
 */
export const AUDIT_ACTIONS = {
  // Student onboarding + assignment (Phase 3)
  STUDENT_ONBOARDED: "STUDENT_ONBOARDED",
  STUDENT_PROFILE_UPDATED: "STUDENT_PROFILE_UPDATED",
  STUDENT_COUNSELLOR_ASSIGNED: "STUDENT_COUNSELLOR_ASSIGNED",
  STUDENT_REQUIREMENT_ADDED: "STUDENT_REQUIREMENT_ADDED",
  STUDENT_REQUIREMENT_UPDATED: "STUDENT_REQUIREMENT_UPDATED",
  STUDENT_TEACHER_ASSIGNED: "STUDENT_TEACHER_ASSIGNED",
  STUDENT_TEACHER_REASSIGNED: "STUDENT_TEACHER_REASSIGNED",
  STUDENT_DELETED: "STUDENT_DELETED",
  PARENT_LINKED: "PARENT_LINKED",
  PARENT_ACCOUNT_PROVISIONED: "PARENT_ACCOUNT_PROVISIONED",
  COUNSELLING_REQUEST_CONVERTED: "COUNSELLING_REQUEST_CONVERTED",

  // Class scheduling (Phase 5). Note the pre-existing participant-side
  // actions (BOOKING_COMPLETED, BOOKING_RATED) keep their old names — the
  // audit viewer groups on the stored string, so they must not be renamed.
  CLASS_SCHEDULED: "CLASS_SCHEDULED",
  CLASS_RESCHEDULED: "CLASS_RESCHEDULED",
  CLASS_CANCELLED: "CLASS_CANCELLED",

  // Packages and advance payment (Phase 4). Financial actions are audited
  // without exception — the brief requires an audit trail for every financial
  // change, and PAYMENT_VERIFIED is the only action that moves a package into
  // ACTIVE, so it is the row a dispute is answered from.
  PACKAGE_ASSIGNED: "PACKAGE_ASSIGNED",
  PACKAGE_CANCELLED: "PACKAGE_CANCELLED",
  PAYMENT_REQUESTED: "PAYMENT_REQUESTED",
  PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  PAYMENT_WEBHOOK_REJECTED: "PAYMENT_WEBHOOK_REJECTED",
  INVOICE_ISSUED: "INVOICE_ISSUED",
  CATALOG_PACKAGE_CREATED: "CATALOG_PACKAGE_CREATED",
  CATALOG_PACKAGE_UPDATED: "CATALOG_PACKAGE_UPDATED",

  // Timetables, class reports, homework, meeting access (Phase 8). The
  // pre-existing MEETING_JOINED literal (app/api/bookings/[id]/video-token)
  // is kept as-is — the session-details view reads it by that name.
  CLASS_TOPIC_SET: "CLASS_TOPIC_SET",
  CLASS_REPORT_SUBMITTED: "CLASS_REPORT_SUBMITTED",
  CLASS_REPORT_UPDATED: "CLASS_REPORT_UPDATED",
  HOMEWORK_ASSIGNED: "HOMEWORK_ASSIGNED",
  HOMEWORK_SUBMITTED: "HOMEWORK_SUBMITTED",
  HOMEWORK_REVIEWED: "HOMEWORK_REVIEWED",
  HOMEWORK_REMOVED: "HOMEWORK_REMOVED",
  MEETING_JOIN_REFUSED: "MEETING_JOIN_REFUSED",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
