# Enrollment, paid demos and teacher IDs — delivery log (2026-12-03)

Brief: "Complete Onboarding, Teacher Management, CRM & Demo Booking". The instruction was to **skip what already exists**. This builds on `docs/lead-to-learning-plan.md` (leads, demos, matching) and `docs/enhancement-audit-and-plan.md` (Razorpay packages). The referenced PPT was **not provided**, so nothing here was checked against it.

## 1. Already built, so skipped

| Brief item | Where it already lives |
| --- | --- |
| Teacher lead list/add/edit/detail/search/filter, status tracking | `/admin/teacher-leads`, `TeacherLead` (17 statuses, a superset of the brief's 8) |
| Teacher onboarding form, documents, draft, submit, progress, verification, approval | `/apply/<token>` + `components/forms/TeacherOnboardingForm.tsx`, `/admin/teacher-onboarding/[id]` |
| Teacher Master view / profile edit | `/admin/mentors` + `/admin/mentors/[id]` (post-onboarding statuses only) |
| Packages Plan A / Plan A+ with class-wise prices, admin editable | `LearningPlan` + `LearningPlanFee`, `/admin/plans` (built in parallel today, migration `20261203150000_learning_plans` pending) |
| Central lead record, dedupe, stage history, activity log, counsellor assignment | `CounsellingRequest` ("Lead"), `LeadStageEvent`, `CounsellingRequestActivity`, `AuditLog`, `/admin/leads` |
| Demo scheduling against real teacher calendars, reschedule/cancel/complete, feedback | `DemoClass`, `/admin/demos`, `/admin/leads/[id]/book-demo` |
| Razorpay: server-created links, signed webhook, provider re-check, amount match, replay dedupe | `lib/payments/*` |
| Student ID generation | `StudentProfile.studentCode` (A01…), assigned on conversion |

## 2. Built in this pass

**Teacher IDs (Task 1.2, 1.4)**
- `TeacherLead.leadCode`: **T001, T002, …** from a Postgres sequence via a column default. Existing leads are backfilled oldest-first. A trigger refuses any edit.
- `MentorProfile.teacherCode`: **M001, M002, …**. A trigger assigns it the first time a profile becomes `ACTIVE`/`VERIFIED`, whichever path does it (super-admin verify, legacy approve, CRM provisioning). It's immutable once set. Numbers are never reused, because the sequence doesn't roll back and rejected or deleted teachers keep their number. Onboarded teachers are backfilled by onboarding date.
- The lead ↔ master link is the existing `TeacherLead.mentorProfileId`. Converting never creates a new lead ID.
- Both IDs show on the teacher leads list and detail, the onboarding list and detail, the Teachers table (new "Master ID" column, plus the original lead ID and onboarding date) and the teacher page. All of these searches accept `T001` and `M001`.
- The onboarding form gains a **Resume/CV** upload slot (`TeacherDocumentType.RESUME`) and **Expected monthly earnings**.

**Student enrollment (Tasks 2–3)**
- `/enroll` is a permanent public page with a 6-step wizard: class group → plan → academics → weekly → details → review. It has a progress bar, selection cards, a per-device draft, validation per step and on the server, and editable review cards.
- `src=qr|web|direct` only attributes the lead. The QR code encodes `/enroll?src=qr` (Admin → Enrollment & Demo Pricing → QR, SVG/PNG download). A header "Enroll" link and a footer link use `?src=web`.
- **Plan recommendation is data, not code.** A plan is offered for a class group when one of its `LearningPlanFee` rows covers those classes. An admin can narrow a group to specific plan codes. Prices come from the server (`/api/enroll/options`, uncached).
- The submission is written to the **existing lead table**: fields are added to `CounsellingRequest`, not a parallel student-lead table. Dedupe matches the same phone or email **and the same student name**, so siblings stay separate leads with separate demo allowances. A repeat submission overwrites preferences (plan, weekly needs) but only fills blank contact fields, and always logs the full submission as an activity.

**Demo pricing engine (Task 4.2)** — `lib/demo-bookings/pricing.ts`, a pure function with 14 unit tests.
- Config (`AppSetting "demo_pricing"`): active, currency (INR), initial fee, included demos (the first counts), additional demos allowed, **a per-step additional fee schedule** (last fee repeats), and an optional per-student cap.
- Rules: a cancelled demo gives its allowance place back; a no-show doesn't. A refunded initial fee closes the allowance. Unpaid bookings open nothing.
- Pricing runs inside a transaction holding a row lock on the lead, so concurrent bookings can't both be priced as "first".

**Demo bookings (Tasks 4.1, 4.3, 4.4)** — new `DemoBooking` table (DB-00001 numbering).
- Statuses: `PAYMENT_PENDING → AWAITING_COUNSELLOR → SCHEDULED → COMPLETED / NO_SHOW`, and `CANCELLED`. A successful payment only moves a booking to *awaiting counsellor*; nothing is scheduled automatically.
- A counsellor schedules through the existing book-demo screen (`?booking=<id>`), which links the `DemoClass`. Reschedule follows the link; cancelling the demo returns the booking to the queue; completing it syncs the booking status.
- `/admin/demo-bookings` (nav: "Paid Demos"): status tabs with counts, payment and counsellor filters, search by name, phone, DB- or L- number. The drawer shows family contact (tel/WhatsApp), the plan, the fee and payment history, demos used, included demos left, what the next demo would cost, counsellor assignment, internal notes, a fresh payment link, schedule, and cancel with reason.
- The lead page gets an "Enrollment & paid demos" panel (form answers, usage, fees paid, staff-created paid bookings with shareable links).
- Families get a no-login status page, `/enroll/demo/<id>?t=<token>` (only the token hash is stored), with pay / retry / book-another.

**CRM (Task 5)** — new lead stages `DEMO_PAYMENT_PENDING` and `DEMO_PAID` ("Paid demo · awaiting counsellor"), placed before Demo scheduled. The brief's workflow maps onto the funnel as:

| Brief stage | `LeadStage` |
| --- | --- |
| New lead | `NEW_INQUIRY` |
| Onboarding started / package selected | `REQUIREMENTS_COLLECTED` (the plan is shown on the lead) |
| Demo payment pending | `DEMO_PAYMENT_PENDING` |
| Paid demo / awaiting counsellor | `DEMO_PAID` |
| Demo scheduled | `DEMO_BOOKED` |
| Demo completed | `DEMO_COMPLETED` |
| Counselling follow-up | `COUNSELLING` (manual) |
| Enrollment payment pending | `PAYMENT_PENDING` |
| Enrolled | `CONVERTED` |
| Lost | `LOST` |

Every move is automatic and forward-only through the existing engine, with history rows.

**Payments (Task 6)** — demo fees reuse the `Payment` table: `studentPackageId` is now nullable, `demoBookingId` is added, and a CHECK requires exactly one of the two. A partial unique index allows one open payment link per booking.
- The amount is always computed on the server, and re-priced on retry.
- Paid is set only by the signed webhook or by a signed callback. A callback is HMAC-checked with the key secret, then re-read from Razorpay with the amount compared, and goes through the same idempotent function.
- A duplicate webhook is a no-op.
- A failed payment leaves the booking payable, and the retry opens a new link and cancels the old one.
- `refund.processed` webhooks now record `refundedMinor/refundedAt` (full refund → `REFUNDED`) for both package and demo payments.
- The revenue summary keeps package figures package-only and reports demo fees separately.

**Admin configuration (Task 7)** — `/admin/enrollment` ("Enrollment & Demo Pricing", `settings.manage`) has four tabs:
- **Demo pricing**, with a live preview of demos 1–6 computed by the same engine the server uses.
- **Enrollment options**: class groups with ranges, plan restriction and the plans offered right now; boards, subjects, classes per week, days, times of day, offline mode, performance levels.
- **QR code & links.**
- **Change history** from `AuditLog`, with full before/after in the metadata.

Settings are read fresh per request, so no redeploy is needed.

## 3. Database — `prisma/migrations/20261203170000_enrollment_demo_pricing` (NOT applied)

Additive. It needs `20261203150000_learning_plans` applied first, which `migrate deploy` does in order.
- New: sequences `teacher_lead_code_seq` and `teacher_master_code_seq`; functions `teacher_code_format`, `next_teacher_lead_code`, `teacher_lead_code_guard` and `mentor_teacher_code_assign`; their two triggers; enums `DemoBookingStatus` and `DemoPricingTier`; table `DemoBooking`.
- New columns: `TeacherLead.leadCode` (backfilled, then NOT NULL + unique), `MentorProfile.teacherCode` (backfilled, unique) and `expectedMonthlyEarnings`, 10 nullable or defaulted enrollment columns on `CounsellingRequest`, and `Payment.demoBookingId/refundedMinor/refundedAt`.
- Enum values: `LeadStage += DEMO_PAYMENT_PENDING, DEMO_PAID`, `TeacherDocumentType += RESUME`.
- Relaxed: `Payment.studentPackageId DROP NOT NULL`, replaced by `Payment_purpose_check`.

**Verified offline:** all 38 migrations replayed in order into an in-memory Postgres (PGlite), with seeded leads and teachers, passing 23 checks:
- backfill order;
- T/M assignment, including the CRM insert path;
- immutability (edit or clear refused);
- no reuse after a late approval;
- T1000 formatting;
- the payment CHECK and the one-open-link index;
- enum order;
- existing leads unaffected.

The live database was not touched.

## 4. Deployment

1. `npx prisma migrate deploy` — applies `learning_plans` and then this migration. No permission seed is needed; only existing keys are used: `leads.read`, `demos.manage` and `settings.manage`.
2. Restart `next dev` / redeploy, because the Prisma client was regenerated.
3. Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Point the webhook at `/api/payments/webhook` and add **`refund.processed`** to the subscribed events. Start with `rzp_test_` keys.
4. Admin → Enrollment & Demo Pricing: save the pricing (defaults until saved: ₹100 initial, 2 included, ₹200 after) and download the QR code.

**Rollback:** revert the code. The schema can stay. The one exception is `Payment.studentPackageId`: old code assumes it's non-null and would break on demo payment rows, so delete those rows before running old code.

## 5. Known limits

- The PPT wasn't supplied, so the flow follows the brief alone.
- The brochure fee table starts at Class 3, so **Class 1–2 shows "counsellor will recommend"** until an admin adds fee rows for classes 1–2 at `/admin/plans`.
- Online payment needs a parent email (a Razorpay requirement); the enrollment form makes email required.
- A public form submitted with someone else's phone and their child's exact name attaches to that lead. That is the brief's dedupe rule. It can't read anything back, contact fields are only ever filled, never overwritten, and a free included demo goes to "awaiting counsellor", who calls the number on file.
- Refunds are issued in the Razorpay dashboard and recorded by webhook; the app doesn't issue them.
- Pricing/options settings are gated on `settings.manage`, which only SUPER_ADMIN holds by default. Grant it per user if an admin needs it.
