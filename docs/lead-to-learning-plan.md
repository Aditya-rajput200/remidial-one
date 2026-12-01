# Remedial One — Lead-to-Learning Enhancement: Audit & Plan

Audit date: 2026-12-01 · Base: commit `e29240e` + uncommitted SEO work in the tree.
Builds on `docs/enhancement-audit-and-plan.md` (the Nov-27 program). That doc's delivery log is still the record of Phases 1–5 and 8. This doc covers the **new brief** ("CRM, Student & Teacher Management System Enhancement") and only plans what that program has not already delivered.

Live DB state: `prisma migrate status` reports **all 27 migrations applied**, so classes, packages, payments, class reports and homework are live.

---

## 1. Requirement → current state

Legend: ✅ exists, reuse · 🟡 partial, extend · ❌ missing

| Brief § | Requirement | State | Where it lives / what's missing |
| --- | --- | --- | --- |
| 3 | Admin nav with all modules | 🟡 | `lib/content/dashboardNav.ts` `adminNav`. Missing: Demo Bookings, Parents, Queries, Capacity/Reports. Mentors still labelled "Mentors". |
| 4.1 | All inquiries in one Inquiry Management | 🟡 | `/admin/inquiries` merges `CounsellingRequest` + `ContactMessage`. **The inline lead form (`/api/leads`) never reaches this table**; it goes only to the separate CRM app + email. |
| 4.1 | "Send to Teacher Leads" | ❌ | `TeacherLead` exists (`/admin/teacher-leads`). There's no transfer path from an inquiry. |
| 4.2–4.3 | Lead fields (type, board, subjects, city/country, NRI, source, counselor, priority, budget, package, e-book, demo status) | 🟡 | `CounsellingRequest` has name/relation/email/phone/classBand/focusArea/preferredTime/message only. No owner, priority, source or commercial fields. **No e-book feature exists anywhere.** |
| 5 | Dedicated `/admin/leads/[id]` page | ❌ | Inquiry detail is a side panel on the list page (`selected` state). The append-only activity log (`CounsellingRequestActivity`) is real and is reused. |
| 6 | 13-stage funnel, auto-advance, status history | ❌ | `LeadStatus` = NEW/CONTACTED/SCHEDULED/CLOSED. Status changes aren't historised. |
| 7 | Demo booking against real teacher availability, emails, completion, feedback | ❌ | No student-demo concept. (`TeacherDemo` is the *teacher-recruitment* demo, which is unrelated.) |
| 8 | Idempotent Convert to Student, history preserved | 🟡 | "Convert to student" already prefills the onboarding wizard. `lib/students/onboarding.ts` dedupes by email and closes the inquiry as CONVERTED. Missing: a stored `convertedStudentId` link back to the lead, carrying demo/package history forward, and phone-based duplicate detection. |
| 9.1 | Student table (teacher, package, classes done, next class, payment, progress) | 🟡 | `/admin/students` shows subjects, teachers, counsellor and parent. Missing: package, payment, next class, progress columns; server-side pagination and filters. |
| 9.2 A–D | Student detail: profile, academics, schedule, attendance | 🟡 | `/admin/students/[id]` + `StudentEnrollmentPanel` + `ScheduleClassForm` + progress report. Needs a tabbed layout and an attendance summary. |
| 9.2 E | Student queries (Open → In Progress → Resolved) | ❌ | No model. `support.read/manage` permissions exist but are unused for students. |
| 9.2 F | Academic performance | ✅ | Assessment engine + `lib/progress/*` + ClassReport. Surface on the new tab only. |
| 9.2 G | Payments & package | 🟡 | Backend done (`lib/payments/*`, balance derived from Booking). **Admin UI was never built** (Phase 4 left open). |
| 10 | Preferred slots → ranked teacher matching with reasons | 🟡 | `StudentSubjectRequirement.preferredSlots` is free text. `MentorAvailability` (day + hour ints) and the SQL overlap check exist. Missing: structured slots, a ranking engine, and availability indicators. |
| 11.2 | Teacher table | 🟡 | `/admin/mentors` lists name, status and counts only. |
| 11.3 | Capacity vs demand by class × subject | ❌ | Can be computed entirely from `MentorProfile.subjects/grades` + `StudentSubjectRequirement` + open leads. No new table needed. |
| 11.4 | Availability mgmt (days, slots, breaks, max hours/students/classes, TZ, unavailability) | 🟡 | `MentorAvailability` weekly windows + `/api/mentors/me/availability`. Missing: caps, date-specific unavailability, a per-teacher TZ, and an admin editor. |
| 11.5 | Teacher detail: students, class performance, reviews | 🟡 | `/admin/mentors/[id]` = profile + recent bookings + suspend. |
| 11.5 | Student → teacher class feedback (verified, no duplicates) | ❌ | `Booking.mentorRating` is the teacher rating the student. There is nothing in the other direction. |
| 12 | Unified scheduling, conflict prevention, TZ | ✅ | `lib/classes/scheduling.ts` (hard overlap check for teacher and student, partial unique indexes, reschedule chain, `PLATFORM_TIMEZONE`). Availability is advisory only, by design, because most teachers have declared none. |
| 13 | Parent profiles, multi-child, admin parent mgmt | 🟡 | `ParentProfile` + `ParentChildLink` are written by onboarding. No admin parent pages and no `/parent` dashboard (Nov Phase 9, not started). |
| 14 | Student/teacher dashboards | ✅/🟡 | Both exist and use real data (timetable, homework, reports, messages). Student queries and feedback need adding. |
| 15 | Payments/revenue view | 🟡 | Data model is complete. Needs the admin UI and a revenue summary. |
| 19 | RBAC enforced server-side | ✅ | `requirePermission` everywhere. New keys get appended. |
| 7.2 | Email retry when delivery fails | ❌ | `sendEmail` is best-effort with no log. The planned `EmailDeliveryLog` was never built. |

---

## 2. Conflicts with the existing architecture

| # | Conflict | Smallest safe change (recommended) |
| --- | --- | --- |
| C1 | **Two lead systems.** The inline website form uses the separate CRM app (`Crm/my-app`) as its system of record, while this app's Inquiries hold counselling and contact forms. The Sep-2026 decision was that the CRM would replace `/admin` over time. Since then, classes, packages, payments and reports have all been built *here*, and the CRM's `Teacher` table is a separate copy that can't see real availability or bookings. | Make **this app's Inquiry Management the system of record**. `/api/leads` also writes a local lead (the CRM forward stays best-effort, so nothing breaks). Demo booking, matching and conversion can only be correct here, where the real teachers and calendar live. **Needs your decision.** |
| C2 | No `Lead` model; `CounsellingRequest` is the de facto lead. | Extend `CounsellingRequest` additively and present it as the "Lead" in the UI. No new parallel table and no data copy, and existing rows keep working. `ContactMessage` stays a general inbox with its own **Send to Teacher Leads** and **Convert to lead** actions. |
| C3 | Demos for leads who aren't students yet. `Booking.studentId` is required and is read as non-null in ~65 places. | New `DemoClass` table (lead × teacher × subject × slot). It **shares the conflict engine**: the overlap SQL checks Booking ∪ DemoClass, so a teacher can't be double-booked across the two, and `/admin/calendar` shows both. Existing class code is untouched. |
| C4 | Free-text `preferredSlots`. | Keep the column. Parse the `"Mon 17:00-18:00"` format with a strict parser and write it from a structured picker from now on. Unparseable legacy strings are shown as notes, never guessed. |
| C5 | Availability is advisory today; the brief says "don't show available if occupied". | The matcher's indicators use **real bookings** (hard) plus declared windows. A teacher with no declared windows shows as "availability not declared", never as "available". The scheduler stays advisory-on-windows so live scheduling isn't frozen. |
| C6 | No e-book exists. | Add an `ebookDownloadedAt` field plus a manual toggle. The auto-stamp hook lands whenever an e-book download is built. |

---

## 3. Database changes (one additive migration per phase, generated offline, applied by you)

- **`CounsellingRequest` +** `leadType`, `stage` (new `LeadStage` enum, 13 values; the old `status` is kept and mapped), `priority`, `source`, `assignedCounselorId`, `board`, `school`, `subjects[]`, `city`, `country`, `residency` (INDIA/NRI/INTL), `learningMode`, `expectedStartDate`, `budget`, `interestedPackageId`, `ebookDownloadedAt`, `lostReason`, `convertedStudentId` (unique), `transferredToTeacherLeadId` (unique), `archivedAt`. Phone becomes optional for inline leads, and email optional too (inline leads are phone-only).
- **`LeadStageEvent`**: append-only stage history (from, to, actor, reason, at).
- **`TeacherLead` +** `sourceInquiryId` / `sourceInquiryKind` (unique), for traceability and so a lead can't be transferred twice.
- **`DemoClass`**: leadId, mentorId, subjectId, gradeLabel, scheduledAt, durationMinutes, mode, status (SCHEDULED/COMPLETED/CANCELLED/RESCHEDULED/NO_SHOW), rescheduledFromId, completedAt, counselorFeedback, teacherFeedback, familyFeedback, guest join token hash, `meetingTokenVersion`.
- **`MentorProfile` +** `timezone`, `maxStudents`, `maxClassesPerDay`, `maxHoursPerWeek`. **`MentorUnavailability`** (date-range blocks, reason).
- **`ClassFeedback`**: bookingId + studentId unique, teaching/clarity/punctuality/overall 1–5, review, visibility.
- **`StudentQuery`**: student, subject?, category, description, priority, status, assignee, resolution notes, plus `StudentQueryEvent` for history.
- **`EmailDeliveryLog`**: template, recipient, related entity, status, attempts, last error. Backs "retry" on demo and booking emails.
- New permission keys: `leads.read`, `leads.manage`, `demos.manage`, `parents.read`, `queries.manage`. COUNSELOR gets leads/demos.

Nothing is dropped, renamed or back-filled destructively. Existing `LeadStatus` rows map to stages in code (NEW→NEW_INQUIRY, CONTACTED→CONTACTED, SCHEDULED→DEMO_BOOKED, CLOSED→CONVERTED or LOST via the activity outcome).

---

## 4. Phases

| Phase | Delivers | Migration |
| --- | --- | --- |
| **A. Lead core** | Lead fields + stage engine (auto-advance rules from §6 of the brief, manual override, history). Inline leads land locally. `/admin/leads` server-paginated table (search, filters, sort; filters kept in the URL so Back preserves them). **`/admin/leads/[id]`** detail page: overview + quick actions, academics, counselling/follow-up, commercial, timeline. Assign counselor. Send to Teacher Leads (one transaction: create TeacherLead + archive inquiry + activity, unique source key). | yes |
| **B. Demos** | Book-a-demo screen on the lead page. Teacher list ranked by subject/class/slot. Conflict check across classes and demos. Confirmation emails to family + teacher with retry. `/admin/demos` table (upcoming/completed/cancelled/rescheduled). Complete/cancel/reschedule. Three-way feedback. Guest join link into the existing LiveKit room. | yes |
| **C. Conversion** | Convert to Student from a lead: idempotent (`convertedStudentId` unique + email/phone duplicate check with a link-to-existing option), carries academics/parent/demo history, reuses the onboarding wizard + service. | (in A) |
| **D. Matching & availability** | Structured preferred slots. `lib/matching/teachers.ts` ranking (P1/P2/P3 with reasons, workload, caps, unavailability). Availability indicators. Admin availability editor on the teacher page. Capacity × demand report. | yes |
| **E. Teacher management** | Rename Mentors → Teachers in the UI (routes unchanged). Richer table + filters. Tabbed `/admin/mentors/[id]`: profile, availability, assigned students, class performance, reviews. Student class-feedback form (only after an attended class, one per class). | yes |
| **F. Student management** | Tabbed student page (profile, academics, schedule, attendance, queries, performance, payments). **Packages/payments admin UI** (closes the Nov Phase-4 gap). Student queries for the student dashboard + admin queue. | yes |
| **G. Parents** | `/admin/parents` list + detail. `/parent` dashboard (multi-child switcher, strictly scoped through APPROVED links). | no |
| **H. Hardening** | Responsive pass on all new pages, negative permission tests, the brief's §22 matrix, deployment + rollback notes. | — |

Order rationale: A → B → C is the revenue path (inquiry → demo → paying student). D depends on B's ranking. E and F are independent of each other.

---

## 5. Risks & limits

- **Live database.** All write-path verification of email-sending flows would email real families. As before, the logic gets verified with read-only queries and unit tests, and the first real run should use a throwaway address.
- **Concurrent edits.** The SEO work in the tree is uncommitted. Each phase only touches its own files and re-reads `schema.prisma` right before editing it.
- **Data quality.** Only 3 of 8 mentor profiles are assignable and almost none have declared availability or subjects, so matching will mostly say "not declared" until the teacher records are filled in. That's an operations task, not code.
- **CRM app.** If C1 goes as recommended, the CRM still receives website leads (unchanged) but stops being the place counselors work. Retiring it is a separate decision.

---

## Appendix — delivery log (2026-12-01)

All eight phases were built in one pass, per the decision to do A–H together. Decisions made with the user: **remidial-one is the lead system of record** (C1), **demos use a pasted meeting URL**, and the migration and permission grants were **applied to the live DB with approval**.

### Database — `prisma/migrations/20261201120000_lead_to_learning` (applied)
Additive only. New enums `LeadStage`, `LeadType`, `LeadResidency`, `PriorityLevel`, `DemoStatus`, `EmailDeliveryStatus`, `StudentQueryCategory`, `StudentQueryStatus`, plus 6 `NotificationType` values. New tables `LeadStageEvent`, `DemoClass`, `EmailDeliveryLog`, `StudentQuery`, `StudentQueryEvent`, `ClassFeedback`, `MentorUnavailability`. New nullable columns on `CounsellingRequest` (lead lifecycle), `ContactMessage` (`transferredAt`, `archivedAt`), `TeacherLead` (unique source back-references), `MentorProfile` (`timezone`, `maxStudents`, `maxClassesPerDay`) and `ParentProfile` (contact fields). There's one `DROP NOT NULL` (`CounsellingRequest.email`) and a hand-written partial unique index `DemoClass(mentorId, scheduledAt) WHERE status='SCHEDULED'`. A backfill mapped the legacy `LeadStatus` onto `stage`: live data has 7 leads at New inquiry and 1 at Contacted, numbered L-00001…L-00008.

Permission keys `leads.read`, `leads.manage` and `demos.manage` were added to `lib/auth/permissions.ts`, and only their RolePermission rows were inserted (SUPER_ADMIN, ADMIN, COUNSELOR; SUPPORT_AGENT gets read). The full seed was **not** run, because `seedRolePermissions` deletes grants that aren't in the defaults.

### What was built
| Area | Pages | APIs | Core logic |
| --- | --- | --- | --- |
| Leads | `/admin/leads` (server-paginated; filters/sort/page kept in the URL), `/admin/leads/new`, `/admin/leads/[id]` (overview + quick actions, progress bar, academics, counselling log, commercial, demos, timeline) | `/api/admin/leads` (+ `options`, `[id]`, `assign`, `stage`, `activities`, `transfer-teacher`), `/api/contact-messages/[id]/transfer-teacher` | `lib/leads/{stages,service,queries,errors}.ts`: forward-only auto stage engine (never auto-LOST/CONVERTED), history rows, phone/email dedupe, atomic Send to Teacher Leads |
| Website intake | — | `/api/leads` (inline form) and `/api/counselling-requests` now save locally; CRM forward kept best-effort | Repeat submissions append to the open lead instead of duplicating it |
| Demos | `/admin/leads/[id]/book-demo`, `/admin/demos`, `/mentor/demos` | `/api/admin/demos` (+ `[id]` reschedule/cancel/complete/feedback), `/api/admin/email-logs/[id]/retry`, `/api/mentor/demos` | `lib/demos/*`: conflict check over classes ∪ demos ∪ leave; out-of-hours needs an explicit override; completion only after the start time; emails sent after save and logged for retry |
| Conversion | Lead → onboarding wizard, prefilled (subjects, slots, demo teacher) | existing `/api/counsellor/students` | `lib/students/onboarding.ts`: refuses an already-converted or transferred lead; conditional link update so a race rolls back; stage → Converted |
| Matching | Ranked teacher list in demo booking and in Assign/Change teacher | `/api/matching/teachers` | `lib/matching/{teachers,slots,classes}.ts`: P1/P2/P3 with reasons, real bookings/demos/leave, per-day + weekly-hour + student caps, "not declared" never shown as available |
| Teachers | `/admin/mentors` (Teachers table + filters), `/admin/mentors/[id]` (tabs: overview, availability editor, students, performance, reviews), `/admin/mentors/capacity` | `/api/admin/mentors` (upgraded), `[id]/overview`, `[id]/availability`, `[id]/unavailability`, `/api/admin/teachers/capacity`, `/api/mentors/me/unavailability` | `lib/teachers/*`: grouped stats (no N+1), capacity × demand from live records |
| Feedback | Rating form on `/student/classes/[id]` | `/api/classes/[id]/feedback` | Only the class's student, only after completion, only if attended; one per class (unique) |
| Students | `/admin/students` (new columns + filters), `/admin/students/[id]` (tabs: profile & subjects, schedule, attendance, queries, performance, payments) | `/api/counsellor/students` (filters, package/next class/completed), `/api/admin/students/[id]/classes` | Attendance from teacher reports + class status only |
| Queries | `/student/queries`, `/parent/queries`, `/admin/queries` | `/api/queries`, `/api/admin/queries` (+ `[id]`) | `lib/students/queries.ts`: scope derived server-side; OPEN → IN_PROGRESS → RESOLVED with history; resolving requires notes |
| Payments | `/admin/payments` (catalog + revenue), packages tab on the student record | `/api/admin/payments/summary` (+ existing Phase-4 APIs) | Closes the Nov Phase-4 UI gap; figures come only from Payment/StudentPackage rows |
| Parents | `/admin/parents`, `/admin/parents/[id]`, `/parent/{dashboard,progress,payments,queries}` | `/api/admin/parents` (+ `[id]`), `/api/parent/children` (+ `[studentId]`) | `lib/parents/overview.ts`: every read re-derives APPROVED links; 404 otherwise |
| Shell | Admin nav: Leads, Demo Bookings, Parents, Student Queries, Payments & Packages, Capacity (filtered by permission); "Mentors" → "Teachers"; parent nav + gate | `/api/admin/me/permissions` | `useUrlState`, `usePermissions`, `AdminBreadcrumbs` (returns to the filtered list) |

### Verification
- `tsc --noEmit` clean. `vitest` **184/184** (new: `lib/leads/__tests__/leadToLearning.test.ts` covers stage rules, slot parsing, class matching, `zonedInstant` incl. DST).
- `eslint app lib components`: no findings in new or changed code. The 1 error + 1 warning that remain were already in unmodified files.
- Hand-written SQL run **read-only** on live data: the duplicate finder matches a reformatted phone and an upper-cased email and excludes itself; the teacher conflict union refuses a half-overlap and allows back-to-back; the leave-duration expression is correct.
- A temporary read-only smoke test (deleted afterwards) ran every new Prisma query shape against the live DB without errors: lead list/detail/views, recommendations, teacher list/overview, capacity, demos, balances.
- **Not exercised:** any write path that emails people (booking a demo, converting, resolving a query, assigning). Do the first real run of each on a throwaway lead/address.

### Deployment
1. Migration — already applied. Fresh environments: `npx prisma migrate deploy`, then `npm run db:seed` (or insert only the three permission keys as above).
2. No new environment variables. Optional: `PLATFORM_TIMEZONE` (default `Asia/Kolkata`).
3. Restart any running `next dev` after pulling (regenerated Prisma client).

### Rollback
Code: revert the commit. The schema can stay: every new column is nullable or defaulted, so the previous code runs against it unchanged. The one exception is `CounsellingRequest.email`. Old code expects it non-null and would fail on phone-only leads created by the new inline-form path. To roll the schema back fully, delete or fill those rows first, then drop the new tables, enums and columns in reverse order.

### Known limitations
- Most teachers haven't declared availability or grade bands, so matching will mostly show "hours not declared" until profiles are filled in. That's data entry, not code.
- The scheduler still treats weekly availability as advisory for regular classes (unchanged Nov decision). Leave periods and demos are hard blocks.
- Demo emails go to the family only if the lead has an email. Inline-form leads are phone-only, and the UI warns about this.
- "Active students" in the teacher table counts distinct students; the matcher's workload counts active subject assignments, so a student taking two subjects with the same teacher counts twice there.
- No e-book download exists yet. The flag is set manually until one does.
- Counsellors can work student queries (`students.assign`) but don't hold `support.manage`.
