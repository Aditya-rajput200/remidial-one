# RemedialOne — Enhancement Audit & Implementation Plan

Audit date: 2026-11-27 · Audited commit: `e0382bf` (plus staged, uncommitted work in the tree)
Scope: `remidial-one/` (the platform). `Crm/my-app` and `Server/` are separate apps and were inspected only where they touch this one.

---

## 0. The system as it exists today

| Concern | Reality |
| --- | --- |
| Framework | Next.js **16.3.3** (App Router, React 19.2). Note: this Next major has breaking changes vs. common knowledge — `node_modules/next/dist/docs/` is the reference. |
| Database | PostgreSQL via Prisma **7.10** — `prisma/schema.prisma`, 2052 lines, 23 applied migrations, ~70 models. |
| Auth | Own implementation: hashed server-side `Session` rows + httpOnly cookie, bcrypt passwords, email verification + reset tokens (`lib/auth/`). No NextAuth. |
| Authorization | Real fine-grained RBAC: `Permission` / `RolePermission` / `UserPermission` (GRANT·REVOKE overrides), 11 roles incl. `COUNSELOR`, catalog in `lib/auth/permissions.ts`, enforcement in `lib/auth/rbac.ts`. |
| Meetings | LiveKit (`lib/video/livekit.ts`), per-booking room, per-user JWT, collaborative whiteboard (Konva) with its own op-log + snapshots. |
| Email | Resend (`lib/email/`), 18 templates, best-effort send that never fails the calling action. |
| In-app notifications | `Notification` model + `lib/notifications/create.ts` + bell in dashboard shells. |
| Files | Vercel Blob (booking-scoped `Note` uploads, teacher documents, blog images). |
| Background work | **One** Vercel cron (`/api/admin/blog/ai/cron`, daily). No queue, no worker. |
| Payments | **None.** No model, no gateway, no routes. |
| Audit log | `AuditLog` model + `lib/audit/log.ts`, used by booking/meeting/teacher/admin actions. |

---

## 1. Existing functionality that works — preserve

These are real, database-backed, and should not be rebuilt.

1. **Auth & sessions** — signup, login, logout, email verification, password reset, change password, session listing/revocation (`app/api/auth/*`).
2. **RBAC** — permission catalog, per-role defaults, per-user overrides, `requireRole` / `requirePermission` / `userHasPermission`. Sensitive keys (`payments.refund`, `meetings.join_any`, `settings.manage`, …) are deliberately withheld from `ADMIN` by default. Keep this design.
3. **Teacher onboarding pipeline (complete, recent, high quality)** — `TeacherLead` → convert → `TeacherOnboardingStage` timeline → documents, counseling, demo, tech assessment → super-admin verification, each with emails + notifications + audit entries (`app/admin/teacher-leads`, `app/admin/teacher-onboarding`, `app/api/teacher-*`).
4. **Assessment engine (large and complete)** — question bank with cognitive/skill taxonomy, module-based assessments with frozen `publishedSnapshot`, student attempt flow with per-question state, manual + AI evaluation, results publishing, and persisted analytics (chapter/topic/skill/cognitive/question metrics + `StudentLearningProfile`).
5. **Live class room** — `app/session/[id]/room`, LiveKit video + whiteboard, `SessionAttendance` rows per join/leave, `actualStartedAt`/`actualEndedAt` derived from them.
6. **Booking-scoped notes** — mentor uploads a file against a booking, only that booking's student can read/download it, email on share (`app/api/notes`).
7. **AI class notes** — whiteboard snapshot → AI summary, one per booking (`ClassNote`).
8. **Admin panel foundations** — server-side gate in `app/admin/layout.tsx`, real stats (`/api/admin/dashboard`), users & roles, students, mentors, bookings list, audit log viewer, inquiries (counselling requests + contact messages with append-only follow-up activity logs).
9. **Marketing/SEO site** — large content engine, sitemaps, AI blog pipeline. Out of scope here; don't disturb.
10. **CRM integration** — service-token webhooks that provision real `STUDENT`/`MENTOR` accounts from the CRM, idempotent by email (`app/api/integrations/crm/*`).
11. **Perf conventions** — Suspense'd auth layouts, `loading.tsx`, the SWR-ish `lib/client/apiCache` (`useApi`) and `lib/client/userScopedStore`. New pages should follow these.

---

## 2. Existing functionality that needs improvement

| # | Area | Problem | File(s) |
| --- | --- | --- | --- |
| 2.1 | Booking permissions | **A student can cancel and reschedule their own classes.** The brief forbids both. | `app/api/bookings/[id]/route.ts` (`cancel`, `reschedule` on `loadOwnedBooking`) |
| 2.2 | Covert admin meeting entry | Moderator tokens are minted with `hidden: true` — the admin joins **invisibly**. The brief explicitly prohibits undisclosed entry and requires a *visible* moderation mode with notification + logging. | `lib/video/livekit.ts` → `createParticipantToken` |
| 2.3 | Meeting time window | A token is valid for 4h and is minted at any time, for any non-cancelled booking. No "only around the scheduled slot" rule; a rescheduled booking's old token keeps working. | `app/api/bookings/[id]/video-token/route.ts` |
| 2.4 | Class scheduling | Nobody can **create** a class. `POST /api/bookings` only rejects students; the admin API can only *cancel*. There is no counsellor/admin scheduling endpoint or UI. | `app/api/bookings/route.ts`, `app/api/admin/bookings/[id]/route.ts` |
| 2.5 | Dead student flows | `/student/find-mentors`, `/student/mentors`, `/book/[mentor]` still present a self-serve booking journey that the API refuses. Buttons that cannot work. | those pages + `studentNav` |
| 2.6 | Student onboarding | The CRM webhook creates a bare `User` + `StudentProfile` (name, email, grade, interests). No counsellor assigned, no teacher assigned, no subject requirements, no package, no parent link, no schedule. | `app/api/integrations/crm/students/route.ts` |
| 2.7 | Progress tracking | `app/student/progress` is computed from `Booking.mentorRating` only. The whole assessment analytics layer (`AssessmentResult`, `TopicMetric`, `SkillMetric`, `StudentLearningProfile`) is **not surfaced** here. Attendance and topics-covered are not in it at all. | `app/student/progress/page.tsx`, `lib/stats/studentStats.ts` |
| 2.8 | Class completion record | The mentor can mark `COMPLETED` and give a 1–10 rating. There is **no topics-covered field**, no per-class attendance mark, no structured progress report. | `Booking` model, `app/api/bookings/[id]` |
| 2.9 | Counsellor role | `COUNSELOR` exists with `teacher_leads.*`, `students.read`, `support.read` and lands in the `/admin` tree, but has **no student-side workflow**: can't onboard, assign, schedule, or see payments. | `lib/auth/permissions.ts`, `app/admin/layout.tsx` |
| 2.10 | Notification coverage | `NotificationType` only covers teacher onboarding + `GENERAL`. Nothing for classes, payments, tests, notes, reports. No delivery-status tracking, no retry, no dedupe. | `prisma/schema.prisma`, `lib/notifications/create.ts` |
| 2.11 | Mentor "Resources" | Still a mock list (the comment in `components/dashboard/NotesPanel.tsx` says so). Real booking notes exist alongside it. | `app/mentor/resources`, `app/student/resources` |
| 2.12 | Double-booking guard | A partial unique index covers `(mentorId, scheduledAt)` exactly; **overlap** from mismatched durations was meant to be checked in the service layer, and that service layer no longer exists (POST is a stub). No student-side conflict check at all. | migration `20260827110000`, `app/api/bookings/route.ts` |
| 2.13 | Timezone | `User.timezone` exists (default `"UTC"`) but dashboards format with `toLocaleDateString("en-IN")` / browser-local. Not applied consistently. | dashboard pages |

---

## 3. Missing functionality — must be implemented

1. **Parent dashboard — does not exist.** No `app/parent/` tree, no parent nav. `ParentProfile` + `ParentChildLink` models exist but **nothing in the codebase ever creates a link** (verified: zero `prisma.parentChildLink` writes). `/api/parents/me` is the only parent endpoint.
2. **Payments and packages — do not exist.** No `Package`, `StudentPackage`, `Payment` or `Invoice` models; no gateway SDK; no routes. The permission keys `payments.read` / `payments.refund` are defined but unused. `app/mentor/earnings` is an explicit fake (`DEMO_HOURLY_RATE = 500`, badge reads "Demo estimate — not real payments").
3. **Class scheduling** by counsellor/admin, with package-balance checks and conflict prevention.
4. **Internal admin calendar** — day/week/month views, filters, click-through to class detail, reschedule/cancel.
5. **Class emails & reminders** — no confirmation email, no 24h reminder, no 15-minute reminder, no scheduled-job infrastructure to send them.
6. **Messaging** — student↔teacher messaging is **100% localStorage demo data**. No `Message`/`Thread` model, no API.
7. **Teacher's class record** — topics covered, attendance marking, structured progress report submission.
8. **Student/parent-visible progress reports** — no `ProgressReport` model.
9. **Counsellor workspace** — assigned students, onboarding wizard, assignment, scheduling, payment follow-up.
10. **Parent payment view** — purchased / scheduled / completed / remaining classes, dues, receipts, invoices.
11. **Business-event analytics stream** — `lib/analytics/events.ts` exists but is marketing-attribution only; no lead→onboarded→paid→attended funnel events.

---

## 4. Dummy / mock / dead-code inventory

The demo layer is `lib/data/*` — a localStorage-backed store seeded with fake records:

- `lib/data/types.ts` — `DEMO_MENTOR` (`demo-mentor-1`), `DEMO_STUDENT` (`demo-student-1`)
- `lib/data/seed.ts` (235 lines) — fabricated sessions, messages, resources, progress
- `lib/data/store.ts` — reads/writes `r1_data_student` / `r1_data_mentor` in `localStorage`
- `lib/data/useStudentData.ts`, `useMentorData.ts` — stitch **real** profile + bookings together with **fake** messages/resources/progress
- `lib/data/bookingAdapter.ts` — maps a real `Booking` to the demo `DashboardSession` shape

**20 pages and 6 components consume it:**

```
app/student/{dashboard,sessions,calendar,learning,progress,resources,messages,profile,mentors,mentors/[mentor]}
app/mentor/{dashboard,sessions,calendar,students,students/[student],resources,messages,profile,settings,earnings}
components/dashboard/{Calendar,MessageThread,NotesPanel,SessionCard,SessionTabs,ThreadList}
```

Per-field truth today: **real** = profile, bookings/sessions, assessments, booking notes, class notes, attendance. **fake** = messages, resources, the dashboard progress bars, earnings.

Also dead or misleading:
- `app/student/find-mentors` (8 lines), `app/student/mentors`, `app/book/[mentor]` — a booking journey the API blocks.
- `app/mentor/earnings` — fake money.
- `SessionCard` reschedule/cancel controls on the student side.

---

## 5. Where the brief conflicts with the code — decisions needed

| # | Issue | Recommendation |
| --- | --- | --- |
| 5.1 | **"Use the existing payment gateway."** There is none — nothing to reuse. | Build one integration, and only one. Recommend **Razorpay** (the app already prices in ₹ and formats `en-IN`; it supports Payment Links, which fit the "parent receives a payment request" flow without us ever handling card data). Needs: account + key id/secret + webhook secret. **Blocker for Phase 4.** |
| 5.2 | **15-minute reminders need sub-hourly scheduling.** Vercel Cron on Hobby is once-daily; per-minute needs Pro. | Design: a `ScheduledNotification` table (one row per planned send, unique on `(kind, bookingId, recipient)` so refreshes and retries can't duplicate) drained by `/api/cron/notifications` every 5 min. Works on Vercel Pro, and the same endpoint can be driven by any external scheduler if the plan is Hobby. **Need to know the plan.** |
| 5.3 | **"Do not implement covert entry"** vs. `hidden: asModerator` in the code today. | Change to visible moderation: `hidden: false`, publish a system message plus an in-app notice to student and teacher on admin join, log join/leave/actions. Remove the hidden path entirely rather than leaving it behind a flag. |
| 5.4 | The brief treats students as unable to reschedule; the code allows it. | Remove student cancel/reschedule from API and UI; counsellor/admin only. |
| 5.5 | Counsellor: separate dashboard tree, or permission-scoped `/admin`? | Keep `/admin` and scope by permission (the gate and shell already handle `COUNSELOR`). Avoids a duplicate shell and duplicate nav. New student-side permission keys: `students.onboard`, `students.assign`, `classes.schedule`, `packages.manage`, `payments.request`. |
| 5.6 | The brief says "do not create duplicate tables", but student **leads** currently live in the CRM app, while `CounsellingRequest` holds website counselling leads here. | Don't add a student `Lead` model. Convert from both existing sources: `CounsellingRequest` (in-app) and the CRM webhook (external). |
| 5.7 | Parents need accounts linked to students, but nothing creates links and parents can't self-link. | The counsellor creates the parent during student onboarding (provision a `PARENT` user + `ParentChildLink` with `status: APPROVED`, password-set email). No self-service linking — that would be an account-takeover path onto a minor's records. |

---

## 6. Database changes required

New models, additive only — no existing table is dropped or reshaped destructively.

**Onboarding / assignment**
- `StudentProfile` += `assignedCounsellorId?`, `onboardedAt?`, `onboardedById?`, `phone?`, `whatsapp?`, `board?`, `school?`, `city?`
- `StudentSubjectRequirement` — student × subject × grade, goals, `classesPerWeek`, `preferredSlots`, `assignedMentorId`, `status`

**Packages & payments**
- `Package` — catalog: name, kind (`FIXED_CLASSES` | `MONTHLY` | `CUSTOM`), `classCount`, price, currency, `validityDays`, `isActive`
- `StudentPackage` — assigned instance: student, package snapshot (name/price/classCount frozen at assignment), subjects, `validFrom`/`validUntil`, `paymentDueDate`, `status` (`DRAFT`→`AWAITING_PAYMENT`→`ACTIVE`→`EXHAUSTED`/`EXPIRED`/`CANCELLED`), `classesPurchased`
- `Payment` — `studentPackageId`, `payerUserId`, `amount`, `currency`, `provider`, `providerOrderId`, `providerPaymentId` (**unique**), `status` (`CREATED`→`PENDING`→`PAID`/`FAILED`/`REFUNDED`), `verifiedAt`, `rawWebhook` Json
- `PaymentWebhookEvent` — provider event id **unique**, for idempotent webhook replay
- `Invoice` — sequential number, `studentPackageId`, `paymentId`, line items Json, `issuedAt`, `pdfUrl?`

**Scheduling**
- `Booking` += `studentPackageId?`, `scheduledById?`, `rescheduledFromId?`, `topicsCovered String[]`, `classSummary?`, `attendanceStatus?` (`PRESENT` | `ABSENT` | `LATE` | `NOT_MARKED`), `completedAt?`, `meetingTokenVersion Int @default(1)`
- `BookingStatus` += `RESCHEDULED`
- Index on `(scheduledAt, status)` for calendar range queries
- A student-side slot guard mirroring the existing mentor partial unique index

**Progress**
- `ProgressReport` — student, mentor, subject, period, `strengths`, `improvements`, `summary`, `visibility`, `createdAt`

**Notifications**
- `NotificationType` += class / payment / test / report / package values
- `ScheduledNotification` — `kind` (`CLASS_CONFIRMATION` | `CLASS_REMINDER_LEAD` | `CLASS_REMINDER_15M` | `PAYMENT_DUE` | …), `bookingId?`, `studentPackageId?`, `recipientUserId`, `sendAfter`, `status` (`PENDING` | `SENT` | `FAILED` | `CANCELLED`), `attempts`, `lastError?`, `sentAt?`, `@@unique([kind, bookingId, recipientUserId])`
- `EmailDeliveryLog` — recipient, template, provider message id, status, timestamps

**Messaging**
- `MessageThread` (student × mentor, optional subject) + `Message` (thread, sender, body, `readAt`)

**Meeting access**
- `MeetingAccessEvent` — bookingId, userId, role-at-join, `mode` (`PARTICIPANT` | `MODERATOR`), join/leave, actions Json

Migration policy: one additive migration per phase, never `migrate reset`, no destructive column changes on existing tables. New permission keys appended to `lib/auth/permissions.ts`, then re-seeded (the seed is additive).

---

## 7. API changes required

**New**
- `POST /api/counsellor/students` — onboard (create/convert → profile, requirements, parent link, assignments) in one transaction
- `PATCH /api/counsellor/students/[id]/assign` — counsellor / mentor / subject assignment
- `GET|POST /api/packages`, `POST /api/students/[id]/packages` — catalog + assignment
- `POST /api/payments/request` (creates the provider order and emails the parent), `POST /api/payments/webhook` (idempotent verification — **the only place a package becomes `ACTIVE`**), `GET /api/payments`, `GET /api/invoices/[id]`
- `POST /api/classes` (schedule — balance check, conflict check, confirmation emails, reminder rows), `PATCH /api/classes/[id]` (reschedule/cancel — cancels and re-plans reminders)
- `GET /api/calendar` — range + filters (student, mentor, subject, status)
- `GET /api/parent/children/[studentId]/{overview,classes,progress,payments}`
- `POST /api/classes/[id]/record` — attendance, topics covered, completion
- `GET|POST /api/progress-reports`
- `GET|POST /api/messages`, `GET /api/messages/[threadId]`
- `POST /api/cron/notifications` — drain `ScheduledNotification` (service-token / `CRON_SECRET` guarded)

**Changed**
- `app/api/bookings/[id]` — drop student `cancel`/`reschedule`; add topics/attendance for the assigned mentor
- `app/api/bookings/[id]/video-token` — time-window check, `meetingTokenVersion` check, visible moderator, `MeetingAccessEvent` row
- `app/api/integrations/crm/students` — accept the richer onboarding payload
- `app/api/admin/dashboard` — add package / payment / class counters

---

## 8. Security improvements

1. Remove the hidden-moderator LiveKit grant; disclose and log every admin join (§5.3).
2. Bind meeting tokens to a time window and to `meetingTokenVersion`, so a forwarded link dies on cancel or reschedule.
3. Parent access scoped strictly through `ParentChildLink.status = APPROVED`; every parent endpoint re-derives the child list server-side and never trusts a `studentId` from the client.
4. Payment state changes only from a signature-verified webhook, keyed on a unique provider event id. No client-reported success is ever trusted. Nothing but the webhook flips a package to `ACTIVE`.
5. No card or bank data stored, or typed into our forms — provider-hosted checkout only.
6. Audit entries for every assignment, schedule change, package assignment, payment state change, refund, and admin meeting action.
7. Counsellors get `payments.read` but **not** `payments.refund` (already the design; keep it).
8. Rate-limit the new public-facing payment-request confirmation route.

---

## 9. Implementation order

Each phase is independently shippable and ends with the tree building and tests passing.

| Phase | Work | Depends on |
| --- | --- | --- |
| **1. Foundations** | New permission keys + seed; `NotificationType` additions; `StudentProfile` fields; `StudentSubjectRequirement`; audit action constants. One migration. | — |
| **2. De-mock the dashboards** | Real `MessageThread`/`Message` + API, replacing demo messaging; retire `lib/data/seed.ts` / `store.ts`; point resources at real booking `Note`s; delete `app/mentor/earnings` and the dead student mentor-discovery pages; remove student cancel/reschedule controls. | 1 |
| **3. Student onboarding & counsellor workspace** | Onboarding wizard (`/admin/students/new`): profile → subjects/requirements → counsellor → mentor → parent link. Counsellor "My students" + follow-ups. Duplicate prevention on conversion from `CounsellingRequest` / CRM. | 1 |
| **4. Packages & advance payment** | Package catalog + assignment; payment request → provider checkout → webhook verification → activation; invoices and receipts; balance ledger. **Needs the gateway decision (§5.1).** | 3 |
| **5. Class scheduling & admin calendar** | `POST /api/classes` with balance + conflict checks; day/week/month calendar with filters; reschedule/cancel with re-planned notifications; class detail drawer. | 4 |
| **6. Secure meetings** | Time-windowed, version-bound tokens; visible moderation; `MeetingAccessEvent` log; moderation controls (remove participant, lock room). | 5 |
| **7. Email & reminders** | `ScheduledNotification` + `/api/cron/notifications`; confirmation, configurable lead reminder (default 24h), 15-minute reminder; cancel and re-plan on schedule changes; `EmailDeliveryLog` + retry; templates for the full event list in the brief. **Needs the cron decision (§5.2).** | 5 |
| **8. Teacher class record & progress** | Topics covered, attendance marking, completion; `ProgressReport` submission; student progress page rebuilt on real attendance + assessment analytics + reports. | 5 |
| **9. Parent dashboard** | `/parent` tree: academic (classes, notes, topics, tests, results, progress) plus financial (package, counts, dues, history, receipts); multi-child switcher. | 4, 8 |
| **10. Analytics & audit** | Business-event stream (lead → onboarded → paid → scheduled → attended → completed), pseudonymous ids, admin funnel view. | 3–9 |
| **11. UI/UX pass** | Lime/white/black consistency, empty / loading / error states, mobile layouts, kill remaining placeholder controls. | 2–10 |
| **12. Test pass** | The brief's full matrix, including the negative tests: unauthorised meeting join, forwarded link after reschedule, parent reading another child, duplicate payment, duplicate reminder, scheduling without balance. | all |

---

## 10. Open dependencies & limitations

**Blocking**
1. **Payment gateway** — which provider, and credentials (test keys are enough to build). Phase 4 cannot be finished without this.
2. **Vercel plan** — determines whether the 15-minute reminder can run on Vercel Cron or needs an external scheduler hitting `/api/cron/notifications`.

**Non-blocking, but needed before go-live**
3. `RESEND_API_KEY` plus a verified sending domain (`EMAIL_FROM` currently defaults to `onboarding@resend.dev`, which won't deliver reliably at volume).
4. LiveKit credentials in the target environment (`/api/bookings/[id]/video-token` returns 503 without them).
5. Package catalog content — real names, class counts, prices, validity.
6. Whether invoices need GST/tax fields and a legal invoice number series. This affects the `Invoice` model: cheap now, expensive later.

**Known limitations of this plan**
- No queue in the stack: reminders are cron-drained, so a 15-minute reminder lands within the poll interval (±5 min), not to the second.
- There are staged, uncommitted changes in the working tree (SEO/perf work). Phase 1 should start from a clean, committed base to keep migrations and diffs legible.
- Production data is never reset; all migrations are additive. Counters (`classesCompleted` and the like) are derived from `Booking` rows rather than stored, so no backfill is required.

---

## Appendix — delivery log

### Phase 1 — Foundations (done, migration not yet applied)

- `prisma/schema.prisma`: `StudentProfile` gains `phone`, `whatsapp`, `board`, `school`, `city`, `assignedCounsellorId`, `onboardedAt`, `onboardedById`; new `StudentSubjectRequirement` (+ `RequirementStatus`); new `MessageThread` / `Message`; `NotificationType` gains the 19 class / payment / learning values the later phases need, so no further enum migration is required for them.
- `prisma/migrations/20261127120000_student_requirements_and_messaging/` — generated offline with `prisma migrate diff` (the schema was never compared against the live database). Fully additive: one `CREATE TYPE`, 19 `ALTER TYPE ... ADD VALUE`, 8 nullable columns on `StudentProfile`, 3 new tables, indexes and foreign keys. Nothing is dropped, altered in place, or back-filled.
- `lib/auth/permissions.ts`: new keys `students.onboard`, `students.assign`, `classes.schedule`, `packages.manage`, `payments.request`. `ADMIN` baseline gains all five; `COUNSELOR` gains them plus `bookings.read`, `attendance.read`, `payments.read` — and still has no `payments.refund`, per §8.7. `FINANCE_MANAGER` gains read-only `students.read` / `bookings.read`.
- Deferred: the audit-action constants module. Phase 1 introduced no new audit actions, and an unused constants file is dead code — it lands with Phase 3, where assignment and onboarding actions first need it.

### Phase 2 — De-mock the dashboards (done)

- **Real messaging.** `lib/messages/dto.ts`, `lib/messages/service.ts`, `app/api/messages/route.ts`, `app/api/messages/[counterpartId]/route.ts`. Who may message whom is derived server-side from the assignment graph (an assigned `StudentSubjectRequirement` or a shared `Booking`) — never from the request — so a student reaches only their assigned teachers and a teacher only their own students. Threads are addressed by counterpart profile id, so an assigned pair who have never spoken still appear in the inbox. Opening a thread marks it read; a new message raises a `NEW_MESSAGE` notification.
- **Demo layer removed.** Deleted `lib/data/seed.ts` and `lib/data/store.ts` (the `localStorage` `r1_data_*` blobs), and the `Message` / `Resource` / `ProgressEntry` / `DEMO_MENTOR` / `DEMO_STUDENT` types. `useStudentData` / `useMentorData` now load only from the API, with no seeded fallback.
- **Fake money gone.** Deleted `app/mentor/earnings` (`DEMO_HOURLY_RATE`) and its nav entry.
- **Fake progress gone.** New `lib/stats/subjectProgress.ts` derives per-subject completed / upcoming / average-score from real bookings. It reports counts, not a percentage: nothing in the data defines how many classes a subject should take until packages land in Phase 4, so a progress bar there would be a fabricated denominator. The student dashboard's "Messages" tile is now a real unread count; "Subjects in progress" became a real average score.
- **Fake resources gone.** Both Resources pages are now just `NotesPanel` + `ClassNotesPanel`, which read real `Note` and `ClassNote` rows. The free-text "Other Materials" list only ever wrote to `localStorage`.
- **Schedule control moved to the counsellor.** `app/api/bookings/[id]` no longer accepts `cancel` or `reschedule` from anyone — participants keep `notes`, `complete` and `rate`. The matching client helpers are gone, `SessionCard` and `SessionTabs` only render Reschedule/Cancel when a handler is passed, and no student or teacher page passes one. Cancellation remains available to admins via `app/api/admin/bookings/[id]`; counsellor rescheduling arrives with Phase 5. **This is a deliberate temporary reduction**: between now and Phase 5 a teacher can no longer cancel their own class, and an admin must do it.
- **Dead CTAs gone.** "Book a Session" / "Find a Mentor" buttons that pointed at the retired self-serve flow now point at messaging. `/student/find-mentors` and `/book/[mentor]` were already redirect stubs and were left as-is.
- Student and teacher nav now say "Classes" and "My Teachers" rather than "Sessions" and "Mentors", matching the brief's language.

Verified: `tsc --noEmit` clean, `eslint` clean on `app`/`lib`/`components` (one pre-existing unused-import warning in in-flight marketing work), `vitest run` 77/77 passing, `next build` succeeds and emits both `/api/messages` routes.

**Not yet applied:** the migration. `DATABASE_URL` points at a live Neon database, so it was generated but not run — messaging and the new fields are inert until it is. See the commands in the handover notes.

### Phase 3 — Student onboarding & counsellor workspace (done)

**Service layer.** `lib/students/onboarding.ts` holds the whole flow. One transaction creates-or-converts the student, writes each subject requirement with its teacher assignment, links the parent, and closes the originating inquiry; emails, notifications and audit entries all happen after it, best-effort, so a notification failure can't roll back an enrollment. `lib/students/errors.ts` keeps the two error classes out of the `server-only` graph so `lib/api/respond.ts` can map them to 409/400. `lib/audit/actions.ts` (deferred from Phase 1) now exists, because this phase introduced ten new audit actions.

**Duplicate prevention** is by email, as the brief requires. A second onboarding of the same address reuses the existing student profile instead of creating a parallel one; an address already held by a non-student role is a 409 naming the clash. A `STUDENT` user with no profile row gets one repaired rather than being refused.

**Teacher assignment is per subject.** `StudentSubjectRequirement` carries `assignedMentorId`, so a student taking two subjects can have two teachers. Hard rule: only `ACTIVE`/`VERIFIED` mentor profiles can be assigned — an unfinished application never reaches a student. Soft rule: whether the teacher lists that subject is reported as a warning and recorded in the audit metadata as `subjectMismatch`, **not** enforced, because most live mentor profiles have no subjects recorded and a hard rule would make assignment impossible today. Moving an already-assigned subject to a different teacher requires a reason, notifies both teachers, and logs as `STUDENT_TEACHER_REASSIGNED`.

**Parents** are provisioned by the counsellor, never self-service (§5.7). A new email gets a `PARENT` account plus a set-password email; an existing parent is reused, so a second child links to the same login. The `ParentChildLink` is created `APPROVED` — the counsellor doing it is the approval. This is the first code in the app that writes `ParentChildLink`, which had been an orphan model.

**API.** `/api/counsellor/options` (subjects, assignable teachers, counsellors — one request for the whole wizard), `/api/counsellor/students` (GET roster with `scope=mine|unassigned|all`; POST onboard), `/api/counsellor/students/[id]` (GET full enrollment state; PATCH counsellor), `.../requirements` (POST add subject), `.../requirements/[requirementId]` (PATCH edit, assign, reassign, pause/resume), `.../parents` (POST link). All behind the Phase 1 permission keys.

**UI.** `components/admin/StudentOnboardingWizard.tsx` — five steps (student → academic → subjects & teachers → parent → review), validated per step, with teachers grouped into "Teaches this subject" and "Other active teachers". `components/admin/StudentEnrollmentPanel.tsx` — the post-onboarding surface on the student detail page: counsellor, subjects with assign/change/pause, and parents. `app/admin/students` now shows subjects, assigned teachers, counsellor and parent state with My/Unassigned/All scopes; `app/admin/students/[id]` reads the richer counsellor endpoint. An inquiry gains **Convert to student**, which prefills the wizard and closes the inquiry as `CONVERTED` on success.

One correctness detail there: on a counselling request the submitted email usually belongs to the *parent*, so it is prefilled as the parent's address and the student's is left blank. Only `relation === "student"` prefills it as the learner's login. Prefilling blindly would have created student accounts on parents' addresses.

**CRM webhook** (`/api/integrations/crm/students`) now accepts the richer contact/academic payload, and a repeat call refreshes those fields instead of discarding them — still idempotent, still never a second account, and it never touches `onboardedAt` (only a counsellor completing onboarding sets that). It deliberately cannot assign a teacher or create requirements: those are the counsellor's decisions.

**Also fixed:** `/api/counsellor/options` originally filtered on `user.status = ACTIVE` while the service layer did not, so the picker hid two teachers the API would have accepted. The filter is gone; login state comes back as an `accountActive` flag the UI shows instead.

Verified: `tsc --noEmit` clean, `eslint` clean (one pre-existing warning in in-flight marketing work), 77/77 tests, `next build` succeeds with all seven new routes emitted. The new Prisma query shapes (null-ordered `orderBy`, filtered relation `_count`, nested assignment selects) were executed read-only against the live database.

**Not verified end-to-end:** the write paths. Exercising onboarding would create real student and parent accounts and send real set-password emails on the production database, so it was not run. First real onboarding should be done on a throwaway address, watching for the student email, the teacher's assignment email, and the parent set-password email.

**Worth knowing from the live data:** there are **no `COUNSELOR` users** — admins will drive this workflow until counsellor accounts exist. Of 8 mentor profiles only 3 are assignable, and 2 otherwise-eligible teachers (including the only biology teacher) can't sign in because their user accounts aren't `ACTIVE`.

### Phase 5 — Class scheduling & admin calendar (done, migration not yet applied)

Built ahead of Phase 4 at the user's request, with the advance-payment gate stubbed rather than skipped: `checkPackageBalance()` in `lib/classes/scheduling.ts` is the single chokepoint every scheduling path already routes through, behind `ENFORCE_PACKAGE_BALANCE`. Today it returns a "not enforced yet" warning that surfaces in the UI; Phase 4 fills in the body and flips the flag without touching the scheduler.

**Migration** `20261127180000_class_scheduling` — additive. `Booking` gains `requirementId` (the enrolled subject a class serves), `scheduledById`, the reschedule chain (`rescheduledFromId` unique self-FK, `rescheduledAt`, `rescheduleReason`) and `meetingTokenVersion`; `BookingStatus` gains `RESCHEDULED`; indexes on `(scheduledAt, status)` and `requirementId`. Plus a hand-written student-side partial unique index mirroring the mentor one from `20260827110000` — checked against live data first: zero existing `(studentId, scheduledAt)` collisions among active rows.

**A class is always scheduled against a `StudentSubjectRequirement`**, which is where the subject and the teacher come from. A class therefore cannot exist for a subject nobody teaches, and the student/teacher pairing on a booking always matches the enrolled assignment. The teacher is never a field the scheduler picks.

**Two check strengths, deliberately different.** Conflicts are hard: an overlap for either the teacher or the student refuses with a 409 listing every clashing date. Teacher availability is advisory: most live mentors have declared none, so refusing out-of-hours slots would make scheduling impossible — they come back as warnings instead. A recurring series (up to 12 weeks) is validated in full before anything is written, so it's all-or-nothing rather than half-committed.

Overlap is computed in SQL (`b.scheduledAt < newEnd AND b.scheduledAt + duration > newStart`) rather than by loading a day's bookings, so a concurrent insert can't slip between a read and a write; the two partial unique indexes catch the exact-instant race either way. This closes the gap noted in audit §2.12 — the old index only caught *identical* start times, so a 60-minute class starting 30 minutes into another was previously allowed.

**Rescheduling keeps history.** The original row is marked `RESCHEDULED` and linked to its replacement rather than being mutated, so "this class moved twice" stays answerable and a reminder queued against the old instant can be cancelled rather than silently retargeted (Phase 7). Both reschedule and cancel bump `meetingTokenVersion`, which is what will kill a forwarded join link once Phase 6 enforces it.

**Timezone.** `MentorAvailability` stores day-of-week plus hour integers with no zone, and `Booking.scheduledAt` is a UTC instant, so comparing them required picking a zone. `lib/time/platform.ts` pins one business clock (`PLATFORM_TIMEZONE`, default `Asia/Kolkata`) and documents that as the product decision. Class emails render in each recipient's own `User.timezone` where they have one, falling back to the platform clock, and always name the zone.

**API.** `POST /api/classes` (schedule, optionally repeating), `PATCH /api/classes/[id]` (reschedule / cancel, reason required to cancel), `GET /api/calendar` (range + student/teacher/subject/status filters, capped at 400 days and 1000 rows). The calendar reads under `bookings.read` rather than `classes.schedule`, so finance and support can see the timetable without being able to change it.

**UI.** `/admin/calendar` — day/week/month views, the four filters the brief asks for, a class detail panel showing attendance, meeting-link state, package state, score and who scheduled it, with reschedule and cancel inline. `ScheduleClassForm` appears there and on a student's record, offered only once a subject has a teacher. A student record links through to the calendar pre-filtered to that student. Added to the admin nav as "Calendar", with "Bookings" kept as the flat list.

**Emails** for schedule / reschedule / cancel go out synchronously to the student, the teacher and every approved parent. The automated 24-hour and 15-minute *reminders* are Phase 7 — they need the scheduled-notification queue, which doesn't exist yet. Scheduling without telling anyone would have been useless, so the confirmation half was pulled forward.

Verified: `tsc --noEmit` clean, `eslint` clean, **89/89 tests** (12 new, covering `zonedParts` and `isWithinAvailability` including boundary, midnight-crossing and multi-window cases), `next build` succeeds with all four routes emitted. The hand-written overlap SQL — the one piece with no compile-time checking — was exercised read-only against live data across five cases: exact slot, self-excluded, half-overlap, back-to-back and a week apart, all correct.

**Not yet applied:** the migration. Phase 5 is inert until it runs — the calendar query selects columns that don't exist yet.

**Not verified end-to-end:** the write paths, for the same reason as Phase 3 — scheduling a class on the live database would email real students, teachers and parents.

### Phase 4 — Packages & advance payment (PARTIAL — backend done, admin UI not built)

Gateway: **Razorpay**, chosen 2026-11-27. No SDK added — the surface needed is three REST calls plus one HMAC check, so `fetch` + `node:crypto` cover it (`lib/payments/razorpay.ts`). **Payment Links**, not embedded checkout: the parent pays on a Razorpay-hosted page, so card data never reaches our forms, servers or database.

**Migration** `20261127200000_packages_and_payments` (additive, **not yet applied**): `Package`, `StudentPackage`, `Payment`, `PaymentWebhookEvent`, `Invoice`, plus `Booking.studentPackageId` and a Postgres `invoice_number_seq`. Money is stored as integer minor units (paise) throughout, matching Razorpay's API so no rounding step sits between our column and theirs.

**Balance is derived, never stored** (`lib/payments/balance.ts`): scheduled/completed/no-show counts come from the Booking rows pointing at a package. That makes the brief's "handle cancelled and rescheduled classes without incorrect balances" true for free — a cancelled class stops counting immediately, and a rescheduled one counts exactly once because the original moves to `RESCHEDULED` while its replacement becomes `CONFIRMED`.

**The Phase 5 stub is now the real gate.** `resolveCoverage` picks the soonest-expiring eligible package (subject-scoped before unrestricted, so entitlement isn't wasted) and refuses with a message naming *why* nothing covers the class — awaiting payment, short by N, expires before the last class, wrong subject. Enforcement is automatic **per student**: the moment a student has any package they must have a paid one with balance. `ENFORCE_PACKAGE_BALANCE` only governs the never-had-a-package case and defaults off, deliberately — switching it on globally would freeze scheduling for the nine existing students who predate advance payment.

**Four independent guards on the webhook** (`lib/payments/webhook.ts`), the only code that can move a payment to PAID or a package to ACTIVE: HMAC signature over raw bytes (timing-safe; unverified payloads are never persisted, so forged floods can't grow the table), replay dedupe on the provider event id, re-reading the payment from Razorpay's API rather than believing the body, and an amount/currency match that refuses and alerts `payments.read` holders on mismatch. HTTP semantics are deliberate: 200 means "don't retry", 500 means "retry".

Invoice numbers come from `nextval`, so two concurrent webhooks can't mint the same one. The Razorpay callback page reports only what our records say — arriving there is never treated as proof of payment.

**Done:** schema + migration, Razorpay client, balance ledger, assignment, payment request (reuses a live link rather than creating a second payable one), idempotent webhook, cancellation (refuses while classes are scheduled; never a refund — `payments.refund` stays unimplemented), invoices with per-record access control, receipt page, callback page. API: `/api/packages`, `/api/packages/[id]`, `/api/counsellor/students/[id]/packages`, `/api/student-packages/[id]`, `.../payment-request`, `/api/payments/webhook`, `/api/invoices/[id]`.

**Not done — picks up here:** the admin UI. No `/admin/packages` catalog screen, and no packages/payments panel on the student record, so today the backend is only reachable by API. Also outstanding: wiring `PACKAGE_LOW_BALANCE` / `PACKAGE_EXPIRING` emails (templates exist, nothing calls them), and a reconciliation view for mismatched or unhandled webhook events.

Verified: `tsc` clean, `eslint` clean, 89/89 tests, `next build` succeeds. **Nothing was exercised against Razorpay** — no keys are set, and no test transaction was attempted.

**Needed before this works:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, a webhook pointed at `/api/payments/webhook` subscribed to `payment_link.paid`, `payment.captured`, `payment.failed`, `payment_link.expired`, and the migration applied. Start with `rzp_test_` keys — the UI and emails label test mode explicitly.

### Phase 8 — Timetables, join window, class reports, progress (done, migration not yet applied)

Requested 2026-11-28. Also pulls forward the join-window half of Phase 6.

**Migration** `20261128090000_timetable_reports_homework` — additive. `Booking` gains `seriesId`, `plannedTopic`, `topicId` (optional link to the existing `Topic` catalog), `topicAssignedById/At`, `completedAt`. New `ClassReport` (1:1 with a class), `Homework`, enums `ClassAttendanceMark` and `HomeworkStatus`, three `HOMEWORK_*` notification types. **Must be applied before this code runs** — `/api/bookings` selects the new columns.

**Daily timetables.** A class can be scheduled once, or at the same time on every selected weekday for 1/2/3 days, 1/2 weeks or 1/2 months (`lib/classes/recurrence.ts`). Day-of-week toggles default to all seven (daily); untick Sunday for "daily except Sunday". "Same time" is a wall-clock promise: `addCalendarDays()` corrects for DST, so 5 pm stays 5 pm in a zone that changes clocks. A month is a calendar month clamped at month-end (31 Jan + 1 month = 28 Feb). Cap: 62 classes. The series is validated in full against **one** range query rather than one query per date, written in a single `createManyAndReturn`, audited one row per class in a single `createMany`, and announced with **one timetable email** per recipient instead of one email per class (a two-month daily series would otherwise send ~180 emails). The form previews the exact count using the same function the server uses. A subject's "Schedule classes" button on the student record opens the scheduler on that subject.

**Topics.** Usually blank at scheduling; set later by the class's teacher (inline on `/mentor/timetable`) or anyone with `classes.schedule` (the admin class page). Free text is what's displayed; a catalog `topicId` is optional. Rescheduling keeps the topic and the series.

**Overview** (`lib/classes/overviewDay.ts`): today's classes until 10 pm platform time; it moves on early once all of today's classes are over (ended, or completed by the teacher's report). It then shows tomorrow, or — if tomorrow is empty — the next day that has classes, named ("Next classes · Friday, 4 Dec"). Exception: a class that's live or inside its join window keeps today on screen, so a 10:30 pm class never disappears while it's happening. Ticks every 30 s, so it rolls over without a reload. Same logic on the teacher's overview.

**Join window** (`lib/classes/joinWindow.ts`, `lib/classes/joinAccess.ts`): opens 15 minutes before the start, closes 30 minutes after the scheduled end. Enforced server-side in both the video-token and whiteboard-ticket routes; the dashboard button is locked with a countdown ("Opens in 12 min") and unlocks on its own. The LiveKit token's lifetime is now bound to the window's close instead of a flat 4 hours, so a saved token can't be reused later. Cancelling or moving a class also closes its LiveKit room (best-effort).

**Moderator entry** (§5.3) — *superseded the same day, see the decision below.* As first shipped, moderators could only join visibly, labelled "(Moderator)".

**Teacher's class report** (`lib/classes/reports.ts`, form at `/mentor/classes/[id]/report`): attendance (present/late/absent), topics covered, summary, understanding and participation (1–5), score (1–10, the existing `mentorRating`), strengths, areas to improve, a note for the family, homework, and file sharing through the existing booking-scoped notes upload. Filing it is what completes the class — PRESENT/LATE → COMPLETED, ABSENT → NO_SHOW — which is the brief's "never counted complete until the teacher records it". The bare "Mark complete" button is gone for that reason. The first filing emails parents a class report; later edits are audited but send nothing, so fixing a typo doesn't re-email every family. Only the class's own teacher can write it; the student, approved parents and `bookings.read` staff can read it. The teacher's overview lists classes still waiting on a report.

**Homework**: students mark work done with an optional note; teachers review handed-in work or remove an item before it's handed in. Pages at `/student/homework` and `/mentor/homework`.

**Progress report** (`lib/progress/aggregate.ts` — pure, `lib/progress/report.ts` — scoped loader): per subject — completed, missed, reports pending, attendance, average understanding/participation/score, topics covered in order, latest strengths/improvements/remarks, homework counts, recent classes. Built only from what teachers recorded: where there's nothing to average it returns `null` and the UI says so. A teacher sees only the subjects *they* teach that student. Shown on the student's Progress page, the teacher's student page and the admin student page; the API already supports approved parents for Phase 9.

**Admin session details** (`/admin/classes/[id]`, linked from the calendar panel): participants, first join, last leave, minutes connected, number of joins, lateness, minutes teacher and student were in the room together, the teacher's report, and every moderator who entered or was refused. A connection that dropped without sending "leave" is counted only up to the room's close. It flags when a teacher marked a student present but the room log has no join from them.

**Bug fixed along the way:** since Phase 5, `/api/bookings` returned `RESCHEDULED` rows and the adapter mapped any unknown status to "upcoming", so a moved class appeared twice on the student and teacher dashboards. Superseded rows are now excluded at the source, and `NO_SHOW` is shown as "missed" in past classes instead of being lumped in with cancellations.

Verified: `tsc` clean, `eslint` clean (one pre-existing warning), **113/113 tests** (24 new: recurrence incl. DST and month clamping, join window and refusal codes, overview day selection incl. the 10 pm and live-class cases, attendance summaries incl. reconnects and dropped connections, progress aggregation incl. null-not-zero), `next build` succeeds with all 14 new routes. The rewritten range-overlap SQL was exercised read-only on live data (match, self-exclusion, and both back-to-back boundaries).

**Not verified end-to-end:** writes against the live database — scheduling a series, filing a report or setting homework would email real families.


### Decision 2026-11-28 — admins may observe invisibly or join visibly

At the user's explicit request, invisible observation is restored alongside visible moderation, reversing §5.3 and the brief's "do not implement covert entry". An admin with `meetings.join_any` now chooses on each entry, from the calendar panel or the class details page:

- **Join visibly** — listed to the student and teacher as "Name (Moderator)", arrives with camera and mic off, and can switch them on.
- **Observe invisibly** — a LiveKit hidden participant: not listed, no join chime, and it can publish nothing (no camera, mic or data messages), so nothing in the room reveals it. It is video-only: the whiteboard is disabled in this mode because its live connection would be visible to the others.

Safeguards kept with it: every moderator join is audited with its mode (`MEETING_JOINED`, `metadata.mode`), refusals too, and both modes appear on the class details page. Both are bound by the same join window as everyone else. A moderator's join and leave are logged but no longer set the class's `actualStartedAt`/`actualEndedAt`, which the student and teacher see and which would otherwise give away a hidden observer who arrived first or left last.

**Open, on the business side:** the privacy policy and terms should state that classes may be monitored for quality and safety. India's DPDP Act requires that users be told how their data is processed, and most participants are minors.
