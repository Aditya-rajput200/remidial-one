import {
  Shuffle,
  MessageSquareQuote,
  LayoutDashboard,
  BookOpen,
  UsersRound,
  CalendarClock,
  Calendar,
  LineChart,
  FolderOpen,
  MessageSquare,
  UserRound,
  GraduationCap,
  Settings,
  ShieldCheck,
  ListChecks,
  Newspaper,
  Inbox,
  UserCog,
  UserPlus,
  Workflow,
  Sparkles,
  Rocket,
  CalendarRange,
  ClipboardList,
  LifeBuoy,
  Presentation,
  CalendarCheck,
  Wallet,
  BarChart3,
  Library,
  ClipboardCheck,
  Dumbbell,
  Trophy,
  Target,
  PenLine,
  FileText,
  BadgeCheck,
  Layers,
  type LucideIcon,
  CreditCard,
  QrCode,
  PiggyBank,
  MessageSquareText,
} from "lucide-react";

export type DashboardNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Admin only: hide the entry from staff without this permission (cosmetic; APIs enforce). */
  permission?: string;
};

export const studentNav: DashboardNavItem[] = [
  { label: "Overview", href: "/student/dashboard", icon: LayoutDashboard },
  { label: "My Learning", href: "/student/learning", icon: BookOpen },
  { label: "My Teachers", href: "/student/mentors", icon: UsersRound },
  { label: "Assessments", href: "/student/assessments", icon: ListChecks },
  { label: "Classes", href: "/student/sessions", icon: CalendarClock },
  { label: "Calendar", href: "/student/calendar", icon: Calendar },
  { label: "Progress", href: "/student/progress", icon: LineChart },
  { label: "Resources", href: "/student/resources", icon: FolderOpen },
  { label: "Messages", href: "/student/messages", icon: MessageSquare },
  { label: "Profile", href: "/student/profile", icon: UserRound },
  // Appended (Phase 8) so the studentBottomNav index lookups below don't shift.
  { label: "Timetable", href: "/student/timetable", icon: CalendarRange },
  { label: "Homework", href: "/student/homework", icon: ClipboardList },
  { label: "Queries", href: "/student/queries", icon: LifeBuoy },
  // Class 3–12 practice centre (Phase 3c). Appended so studentBottomNav's
  // index lookups below don't shift.
  { label: "Practice", href: "/student/practice", icon: Dumbbell },
  // Phase 6 (2026-12-03), appended for the same index reason.
  { label: "My Syllabus", href: "/student/syllabus", icon: BookOpen },
  { label: "Achievements", href: "/student/achievements", icon: Trophy },
  // Learning plans & class-wise fees (2026-12-03), appended for the same reason.
  { label: "Plans & Fees", href: "/student/plans", icon: Layers },
  // Fee & class-credit system (2026-12-03): classes left, package, renewal.
  { label: "My Package", href: "/student/fees", icon: Wallet },
];

export const mentorNav: DashboardNavItem[] = [
  { label: "Overview", href: "/mentor/dashboard", icon: LayoutDashboard },
  { label: "Profile", href: "/mentor/profile", icon: GraduationCap },
  { label: "Students", href: "/mentor/students", icon: UsersRound },
  { label: "Assessments", href: "/mentor/assessments", icon: ListChecks },
  { label: "Classes", href: "/mentor/sessions", icon: CalendarClock },
  { label: "Calendar", href: "/mentor/calendar", icon: Calendar },
  { label: "Resources", href: "/mentor/resources", icon: FolderOpen },
  { label: "Messages", href: "/mentor/messages", icon: MessageSquare },
  { label: "Settings", href: "/mentor/settings", icon: Settings },
  // Appended (Phase 8) so the mentorBottomNav index lookups below don't shift.
  { label: "Timetable", href: "/mentor/timetable", icon: CalendarRange },
  { label: "Homework", href: "/mentor/homework", icon: ClipboardList },
  { label: "Demo Classes", href: "/mentor/demos", icon: Presentation },
  // Class 3–12 Phase 7 (2026-12-03), appended for the same reason.
  { label: "Learning Gaps", href: "/mentor/gaps", icon: Target },
  { label: "Earnings", href: "/mentor/earnings", icon: Wallet },
];

export const adminNav: DashboardNavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Teachers", href: "/admin/mentors", icon: GraduationCap },
  { label: "Students", href: "/admin/students", icon: UsersRound },
  { label: "Calendar", href: "/admin/calendar", icon: Calendar },
  { label: "Inquiries", href: "/admin/inquiries", icon: Inbox },
  { label: "Blog", href: "/admin/blog", icon: Newspaper },
  { label: "Audit Log", href: "/admin/audit", icon: ShieldCheck },
  { label: "Assessments", href: "/admin/assessments", icon: ListChecks },
  // Appended, not inserted — adminBottomNav below indexes into this array
  // directly, so new entries go at the end to avoid shifting those lookups.
  { label: "Users & Roles", href: "/admin/users", icon: UserCog },
  { label: "Teacher Leads", href: "/admin/teacher-leads", icon: UserPlus },
  { label: "Teacher Onboarding", href: "/admin/teacher-onboarding", icon: Workflow },
  { label: "AI Blog", href: "/admin/blog/ai", icon: Sparkles },
  { label: "Ready to Publish", href: "/admin/blog/ai/ready", icon: Rocket },
  // Lead-to-learning (2026-12-01), appended per the note above.
  { label: "Leads", href: "/admin/leads", icon: Inbox, permission: "leads.read" },
  { label: "Demo Bookings", href: "/admin/demos", icon: CalendarCheck, permission: "leads.read" },
  { label: "Parents", href: "/admin/parents", icon: UsersRound, permission: "students.read" },
  { label: "Student Queries", href: "/admin/queries", icon: LifeBuoy, permission: "support.read" },
  { label: "Payments & Packages", href: "/admin/payments", icon: Wallet },
  { label: "Capacity & Demand", href: "/admin/mentors/capacity", icon: BarChart3, permission: "mentors.read" },
  // Owner alert emails (2026-12-01), appended per the note above.
  { label: "Settings", href: "/admin/settings", icon: Settings, permission: "settings.manage" },
  // First-party visitor analytics (2026-12-01), appended per the note above.
  { label: "Website Analytics", href: "/admin/analytics", icon: LineChart, permission: "analytics.read" },
  // Class 3–12 curriculum layer (2026-12-02), appended per the note above.
  { label: "Curriculum", href: "/admin/curriculum", icon: Library, permission: "curriculum.manage" },
  // Question governance (Phase 3b). The bank is open to every admin-area
  // author; review needs questions.review.
  { label: "Question Bank", href: "/admin/question-bank", icon: ListChecks, permission: "questions.review" },
  { label: "Question Review", href: "/admin/question-review", icon: ClipboardCheck, permission: "questions.review" },
  { label: "Question Coverage", href: "/admin/question-coverage", icon: BarChart3, permission: "questions.review" },
  // Guest blog writers (2026-12-02), appended per the note above.
  { label: "Blog Writers", href: "/admin/blog/writers", icon: BadgeCheck, permission: "cms.read" },
  // Runtime 301/302 redirects (2026-12-05), appended per the note above.
  { label: "Redirects", href: "/admin/redirects", icon: Shuffle, permission: "cms.read" },
  // Learning plans (Plan A / A+) & class-wise fees (2026-12-03), appended per the note above.
  { label: "Learning Plans", href: "/admin/plans", icon: Layers, permission: "packages.manage" },
  // Public enrollment + paid demos (2026-12-03), appended per the note above.
  { label: "Paid Demos", href: "/admin/demo-bookings", icon: CreditCard, permission: "leads.read" },
  { label: "Enrollment & Demo Pricing", href: "/admin/enrollment", icon: QrCode, permission: "settings.manage" },
  // Teacher demo classes in our own classroom (2026-12-03), appended per the note above.
  { label: "Teacher Demos", href: "/admin/teacher-demos", icon: Presentation, permission: "teacher_onboarding.read" },
  // Business analytics, finance & profitability (2026-12-03), appended per the note above.
  { label: "Business & Finance", href: "/admin/finance", icon: PiggyBank, permission: "finance.read" },
  // Fees, payments, class credits, reminders, reconciliation (docs/fee-payment-system.md).
  { label: "Fees & Billing", href: "/admin/billing", icon: Wallet, permission: "payments.read" },
  { label: "Communication", href: "/admin/communication", icon: MessageSquareText, permission: "communication.read" },
  // Parent reviews + Google review follow-through (2026-12-08), appended per the note above.
  { label: "Parent Reviews", href: "/admin/reviews", icon: MessageSquareQuote, permission: "leads.read" },
];

// Guest blog writer studio (/write) — separate from the admin panel.
export const writerNav: DashboardNavItem[] = [
  { label: "Dashboard", href: "/write/dashboard", icon: LayoutDashboard },
  { label: "My Posts", href: "/write/posts", icon: FileText },
  { label: "Write", href: "/write/new", icon: PenLine },
  { label: "Author Profile", href: "/write/profile", icon: UserRound },
];
export const writerBottomNav: DashboardNavItem[] = writerNav;

// Parent dashboard (2026-12-01). Each page has a child switcher; every API
// call re-derives the parent's APPROVED children server-side.
export const parentNav: DashboardNavItem[] = [
  { label: "Overview", href: "/parent/dashboard", icon: LayoutDashboard },
  { label: "Progress", href: "/parent/progress", icon: LineChart },
  { label: "Learning", href: "/parent/learning", icon: BookOpen },
  { label: "Fees & Classes", href: "/parent/payments", icon: Wallet },
  { label: "Queries", href: "/parent/queries", icon: LifeBuoy },
];
export const parentBottomNav: DashboardNavItem[] = parentNav;

// Overview / Teachers / Students / Calendar — deliberately the first four
// entries of adminNav. Bookings (formerly index 4) was removed from the nav
// on 2026-12-01; the Calendar replaces it. Re-check if the order changes.
export const adminBottomNav: DashboardNavItem[] = [
  adminNav[0],
  adminNav[1],
  adminNav[2],
  adminNav[3],
];

// Mobile bottom nav shows a compact subset; the rest live in the drawer.
// Indices below are Overview / Sessions / Calendar / Resources — kept as
// direct index lookups (not label search) to match the rest of this file;
// re-check these whenever studentNav's order changes.
export const studentBottomNav: DashboardNavItem[] = [
  studentNav[0],
  studentNav[4],
  studentNav[5],
  studentNav[7],
];

// Indices below are Overview / Classes / Resources / Calendar. Re-check them
// whenever mentorNav's order changes (removing Earnings did not shift these —
// it sat after index 6).
export const mentorBottomNav: DashboardNavItem[] = [
  mentorNav[0],
  mentorNav[4],
  mentorNav[6],
  mentorNav[5],
];
