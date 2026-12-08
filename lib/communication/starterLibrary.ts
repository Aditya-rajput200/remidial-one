/**
 * Starter communication library: professional email + WhatsApp templates and
 * the automation flows that use them, covering the lead, student, teacher
 * pipeline and onboarded-teacher lifecycles.
 *
 * Installed by POST /api/admin/communication/starter-library — idempotent by
 * name, so re-running only adds what is missing and never overwrites edits.
 *
 * What the app ALREADY sends as hard-coded transactional mail (lib/email/
 * templates.ts) is deliberately not duplicated here: counselling confirmation,
 * demo booked / moved / cancelled, student account ready / enrolled, payment
 * request / received / failed, low class balance, teacher application link,
 * counseling call scheduled, teacher approved / rejected / needs correction.
 * These flows are the follow-up layer around those moments.
 *
 * Copy rules: plain, warm, professional; no emojis; every variable that can
 * be empty for a real contact carries a fallback so nobody is skipped.
 * WhatsApp bodies cannot use fallbacks (Meta rule), so they only use
 * variables that are always present for their audience.
 */
import type { CommAudienceKey, TriggerKey } from "@/lib/communication/constants";
import type { FilterGroup } from "@/lib/communication/filters";

const SITE = "https://www.remedial-one.in";

export type StarterEmailTemplate = {
  name: string;
  category: string;
  purpose: "MARKETING" | "SERVICE";
  subject: string;
  previewText: string;
  header: string;
  bodyHtml: string;
  footer?: string;
  ctaLabel?: string;
  ctaUrl?: string;
};

export type StarterWhatsAppTemplate = {
  name: string;
  category: "MARKETING" | "UTILITY";
  language: "en";
  recipientType: "STUDENTS" | "TEACHERS" | "LEADS" | "TEACHER_LEADS" | "TEACHER_ONBOARDING";
  headerType: "NONE" | "TEXT";
  headerText?: string;
  body: string;
  footer?: string;
  buttons?: { type: "URL" | "QUICK_REPLY"; text: string; url?: string }[];
  variableExamples: Record<string, string>;
};

/** Steps reference templates by name; the installer swaps in ids. */
export type StarterStep = {
  key: string;
  type: "SEND_EMAIL" | "WAIT" | "CONDITION";
  template?: string;
  waitMinutes?: number;
  condition?: FilterGroup;
  nextKey?: string | null;
  trueKey?: string | null;
  falseKey?: string | null;
};

export type StarterAutomation = {
  name: string;
  description: string;
  audience: CommAudienceKey;
  trigger: TriggerKey;
  triggerConfig?: { toStatus?: string; daysBefore?: number; recipientRole?: "STUDENT" | "PARENT" | "BOTH" };
  purpose: "MARKETING" | "SERVICE";
  steps: StarterStep[];
};

const HOUR = 60;
const DAY = 24 * HOUR;

const p = (...lines: string[]) => lines.map((l) => `<p>${l}</p>`).join("");
const ul = (...items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const h3 = (t: string) => `<h3>${t}</h3>`;
const signoff = (team = "Team {{company_name|Remedial One}}") => p(`Warm regards,<br>${team}`);
const helpLine = p(
  "If you have any questions, simply reply to this email or write to us at {{support_email|our support desk}}. We usually respond within a few working hours.",
);

const FOOTER_LEADS = "You are receiving this because you enquired about one-to-one learning with Remedial One.";
const FOOTER_STUDENTS = "You are receiving this as a registered student or parent at Remedial One.";
const FOOTER_TEACHERS = "You are receiving this because you applied to teach with Remedial One.";
const FOOTER_MENTORS = "You are receiving this as a mentor on the Remedial One platform.";

// ---------------------------------------------------------------------------
// Email templates
// ---------------------------------------------------------------------------

export const STARTER_EMAIL_TEMPLATES: StarterEmailTemplate[] = [
  // ----- Leads ------------------------------------------------------------
  {
    name: "Lead | Welcome and next steps",
    category: "Welcome",
    purpose: "SERVICE",
    subject: "Thank you for reaching out to {{company_name|Remedial One}}",
    previewText: "Here is what happens next, and how we will help {{student_name|your child}} learn with confidence.",
    header: "Thank you for your enquiry",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Thank you for getting in touch with us about {{student_name|your child}}'s learning. We have received your details and a learning counsellor will reach out to you shortly.",
      ) +
      h3("What happens next") +
      ul(
        "<strong>A short counselling call</strong> to understand {{student_name|your child}}'s current level, goals and any learning gaps.",
        "<strong>A personalised learning plan</strong> with the right mentor, subjects and class frequency.",
        "<strong>A demo class</strong> so you can experience one-to-one teaching before you decide.",
      ) +
      p("There is nothing you need to prepare. If it helps, keep recent marks or school feedback handy for the call.") +
      helpLine +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "See how it works",
    ctaUrl: `${SITE}/one-to-one-tuition`,
  },
  {
    name: "Lead | How one-to-one learning works",
    category: "Follow-up",
    purpose: "MARKETING",
    subject: "How one-to-one learning helps {{student_name|your child}} close learning gaps",
    previewText: "One student, one mentor, one plan built around how your child learns.",
    header: "One student. One mentor. One learning journey.",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Every child learns differently. In a busy classroom, small gaps in understanding are easy to miss, and they quietly grow into bigger ones. Our approach is built to find and fix those gaps early.",
      ) +
      h3("What makes our classes different") +
      ul(
        "<strong>Dedicated mentor:</strong> the same experienced teacher in every class, so nothing has to be re-explained.",
        "<strong>Gap-first planning:</strong> we start by identifying exactly where {{student_name|your child}} is struggling, then build forward.",
        "<strong>Board-aligned teaching:</strong> lessons follow the {{board|school}} syllabus for {{class_name|your child's class}}.",
        "<strong>Visible progress:</strong> class reports and regular assessments that you can see from your parent dashboard.",
      ) +
      p("If you would like to talk this through with a counsellor, simply reply to this email and we will call you at a time that suits you.") +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Speak to a counsellor",
    ctaUrl: `${SITE}/book-counselling`,
  },
  {
    name: "Lead | Invitation to book a demo class",
    category: "Demo",
    purpose: "MARKETING",
    subject: "Experience a one-to-one class with {{student_name|your child}}",
    previewText: "A demo class is the easiest way to see if one-to-one learning is the right fit.",
    header: "See the difference in a single class",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "The best way to know whether one-to-one learning is right for {{student_name|your child}} is to experience it. We would like to invite you to a demo class with one of our mentors.",
      ) +
      h3("In the demo class, your child will") +
      ul(
        "Work through a topic they find difficult, at their own pace.",
        "Get a quick assessment of strengths and areas that need attention.",
        "Meet the kind of mentor they will learn with every week.",
      ) +
      p("After the class, we will share honest feedback and a recommended plan. There is no obligation to continue.") +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Book a demo class",
    ctaUrl: `${SITE}/book-counselling`,
  },
  {
    name: "Lead | Final check-in",
    category: "Follow-up",
    purpose: "MARKETING",
    subject: "Is now a good time to talk about {{student_name|your child}}'s learning?",
    previewText: "We have not been able to connect yet. Here is a simple way to pick this up whenever you are ready.",
    header: "We are here when you are ready",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "We have not been able to connect with you since your enquiry, and we did not want you to miss out on support for {{student_name|your child}}.",
      ) +
      p(
        "If timing was the issue, simply reply to this email with a convenient day and time and our counsellor will call you then. If your plans have changed, no action is needed and we will not keep following up.",
      ) +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Choose a time to talk",
    ctaUrl: `${SITE}/book-counselling`,
  },
  {
    name: "Lead | Demo class preparation guide",
    category: "Demo",
    purpose: "SERVICE",
    subject: "Getting ready for {{student_name|your child}}'s demo class",
    previewText: "A few simple steps so the demo class runs smoothly.",
    header: "Your demo class is booked",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Thank you for booking a demo class for {{student_name|your child}} on <strong>{{demo_date|the scheduled date}}</strong> at <strong>{{demo_time|the scheduled time}}</strong>. The joining link has been shared separately in your booking confirmation.",
      ) +
      h3("A quick checklist before the class") +
      ul(
        "A laptop or tablet with a working camera and microphone. A phone works, but a larger screen is better.",
        "A stable internet connection and a quiet place to sit.",
        "A notebook, pen and the school textbook for the subject.",
        "A list of topics your child finds difficult, if you have one.",
      ) +
      p("Please join two to three minutes early. A parent is welcome to stay for the last few minutes to hear the mentor's feedback.") +
      p("If you need to reschedule, reply to this email as early as possible and we will find another slot.") +
      signoff(),
    footer: FOOTER_LEADS,
  },
  {
    name: "Lead | Demo payment reminder",
    category: "Fees & payments",
    purpose: "SERVICE",
    subject: "Complete your booking to confirm {{student_name|your child}}'s demo class",
    previewText: "Your demo slot is reserved. Complete the payment to confirm it.",
    header: "Your demo slot is waiting",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "We have reserved a demo class for {{student_name|your child}}, but the booking payment is still pending. Once it is complete, we will confirm the slot and share the joining link.",
      ) +
      p(
        "If you faced any difficulty while paying, or would like a different date, simply reply to this email and {{assigned_counsellor|our counsellor}} will help you.",
      ) +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Contact us",
    ctaUrl: `${SITE}/contact`,
  },
  {
    name: "Lead | After the demo: next steps",
    category: "Follow-up",
    purpose: "SERVICE",
    subject: "Thank you for attending the demo class, {{lead_name|Parent}}",
    previewText: "Here is a summary of the next steps for {{student_name|your child}}'s learning plan.",
    header: "Thank you for attending the demo",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Thank you for attending the demo class with us. We hope {{student_name|your child}} enjoyed the session and found it useful.",
      ) +
      h3("What happens next") +
      ul(
        "Our counsellor will share the mentor's feedback and the areas we recommend focusing on.",
        "We will recommend a learning plan with the right number of classes per week.",
        "Once you choose a plan, we will set up the timetable with the same mentor wherever possible.",
      ) +
      p("You can review our learning plans and fees at any time using the link below.") +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "View learning plans",
    ctaUrl: `${SITE}/online-tuition`,
  },
  {
    name: "Lead | Choose a learning plan reminder",
    category: "Follow-up",
    purpose: "MARKETING",
    subject: "Continue {{student_name|your child}}'s progress after the demo",
    previewText: "Keep the momentum from the demo class going with a plan that fits your schedule.",
    header: "Keep the momentum going",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "A few days have passed since {{student_name|your child}}'s demo class. Learning gaps are easiest to close while the concepts are still fresh, so we wanted to check whether you have any questions about the recommended plan.",
      ) +
      ul(
        "Plans can be chosen per subject and adjusted later.",
        "Classes are scheduled around your child's school timetable.",
        "You can track every class, report and assessment from the parent dashboard.",
      ) +
      p("Reply to this email or call {{support_number|our support team}} and we will help you finalise the plan.") +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "View learning plans",
    ctaUrl: `${SITE}/online-tuition`,
  },
  {
    name: "Lead | Enrollment payment reminder",
    category: "Fees & payments",
    purpose: "SERVICE",
    subject: "One step left to start {{student_name|your child}}'s classes",
    previewText: "Your learning plan is ready. Complete the payment to confirm enrollment.",
    header: "Your learning plan is ready",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Thank you for choosing a learning plan for {{student_name|your child}}. The enrollment payment is still pending. As soon as it is complete, we will confirm the mentor and share the class timetable.",
      ) +
      p(
        "If the payment link has expired, or you would like to discuss the plan once more, reply to this email and {{assigned_counsellor|our counsellor}} will assist you.",
      ) +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Contact us",
    ctaUrl: `${SITE}/contact`,
  },
  {
    name: "Lead | Study resource follow-up",
    category: "Follow-up",
    purpose: "MARKETING",
    subject: "Making the most of the study resource you downloaded",
    previewText: "A few suggestions on using it well, and a free counselling call if you need more help.",
    header: "Thank you for downloading our resource",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p("Thank you for downloading our study resource. We hope it is useful for {{student_name|your child}}.") +
      h3("Three ways to get the most from it") +
      ul(
        "Use it in short, regular sessions of 20 to 30 minutes instead of one long sitting.",
        "Note down the questions your child gets stuck on. Those point to the real learning gaps.",
        "Revisit the difficult sections after a week to check what has been retained.",
      ) +
      p("If those notes show a pattern of difficulty, a free counselling call can help you decide what to do next.") +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Book a free counselling call",
    ctaUrl: `${SITE}/book-counselling`,
  },
  {
    name: "Lead | Re-engagement",
    category: "Follow-up",
    purpose: "MARKETING",
    subject: "Checking in on {{student_name|your child}}'s learning",
    previewText: "If things have changed since we last spoke, we would be glad to help.",
    header: "It has been a while",
    bodyHtml:
      p("Dear {{lead_name|Parent}},") +
      p(
        "Some time has passed since we last spoke about {{student_name|your child}}'s learning. Often, a new term, an upcoming exam or a recent report card changes priorities, so we wanted to check in.",
      ) +
      p(
        "If you would like support now, we can start with a fresh counselling call and a demo class. If not, no reply is needed and we will not contact you about this enquiry again.",
      ) +
      signoff(),
    footer: FOOTER_LEADS,
    ctaLabel: "Book a counselling call",
    ctaUrl: `${SITE}/book-counselling`,
  },

  // ----- Students / parents ----------------------------------------------
  {
    name: "Student | Getting started guide",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Getting started with your classes at {{company_name|Remedial One}}",
    previewText: "Your dashboard, your timetable, and how to get the most out of every class.",
    header: "Welcome to your learning journey",
    bodyHtml:
      p("Dear {{student_name|Student}},") +
      p("Welcome to {{company_name|Remedial One}}. We are glad to have you with us. Here is a quick guide to help you settle in.") +
      h3("Your dashboard") +
      ul(
        "<strong>Classes and timetable:</strong> see upcoming classes and join them with one click.",
        "<strong>Homework and notes:</strong> your mentor shares notes and practice work after each class.",
        "<strong>Progress:</strong> class reports and assessment results, also visible to your parents.",
        "<strong>Messages:</strong> reach your mentor or our support team directly.",
      ) +
      h3("Tips for a great start") +
      ul(
        "Join every class a couple of minutes early from a quiet place.",
        "Keep your textbook and notebook ready, and note down questions as they come up.",
        "Complete homework before the next class so your mentor can build on it.",
      ) +
      helpLine +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "Open my dashboard",
    ctaUrl: `${SITE}/student/dashboard`,
  },
  {
    name: "Student | Two-week check-in",
    category: "Progress",
    purpose: "SERVICE",
    subject: "How are the classes going, {{student_name|there}}?",
    previewText: "Two weeks in. We would love to hear how things are going.",
    header: "Your two-week check-in",
    bodyHtml:
      p("Dear {{student_name|Student}},") +
      p(
        "It has been about two weeks since classes began. This is a good moment to pause and check that everything is working well for you and your family.",
      ) +
      ul(
        "Is the class timing still convenient?",
        "Is the pace right, neither too fast nor too slow?",
        "Is there a topic you would like your mentor to spend more time on?",
      ) +
      p(
        "Simply reply to this email with your thoughts. Parents are welcome to reply too. Your feedback goes straight to {{assigned_counsellor|your counsellor}}, who will make any changes needed.",
      ) +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "View my progress",
    ctaUrl: `${SITE}/student/progress`,
  },
  {
    name: "Student | Fee payment reminder",
    category: "Fees & payments",
    purpose: "SERVICE",
    subject: "Payment reminder: {{package_name|your learning plan}}",
    previewText: "A gentle reminder that a payment is pending for {{student_name|your child}}'s plan.",
    header: "Payment reminder",
    bodyHtml:
      p("Dear {{parent_name|Parent}},") +
      p("This is a gentle reminder that a payment is pending for {{student_name|your child}}'s learning plan.") +
      `<table><tr><th>Plan</th><td>{{package_name|Learning plan}}</td></tr><tr><th>Amount due</th><td>{{fee_amount|As shown on the payment page}}</td></tr><tr><th>Student ID</th><td>{{student_id|On your dashboard}}</td></tr></table>` +
      p(
        "You can pay securely using the button below. If you have already paid, please ignore this email. It can take a short while for payments to reflect.",
      ) +
      helpLine +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "Pay now",
    ctaUrl: "{{payment_link|" + `${SITE}/student/fees` + "}}",
  },
  {
    name: "Student | Final payment reminder",
    category: "Fees & payments",
    purpose: "SERVICE",
    subject: "Action needed: payment pending for {{package_name|your learning plan}}",
    previewText: "To keep classes running without a break, please complete the pending payment.",
    header: "Payment still pending",
    bodyHtml:
      p("Dear {{parent_name|Parent}},") +
      p(
        "We have not yet received the payment of <strong>{{fee_amount|the pending amount}}</strong> for {{student_name|your child}}'s {{package_name|learning plan}}. To keep classes running without interruption, please complete it at the earliest.",
      ) +
      p(
        "If something is holding you back, such as a question about the plan or a payment that did not go through, reply to this email and we will sort it out with you.",
      ) +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "Complete payment",
    ctaUrl: "{{payment_link|" + `${SITE}/student/fees` + "}}",
  },
  {
    name: "Student | Plan renewal reminder",
    category: "Fees & payments",
    purpose: "SERVICE",
    subject: "{{package_name|Your learning plan}} is due for renewal soon",
    previewText: "Renew in advance so {{student_name|your child}}'s classes continue without a break.",
    header: "Your plan is due for renewal",
    bodyHtml:
      p("Dear {{parent_name|Parent}},") +
      p(
        "{{student_name|Your child}}'s current plan, <strong>{{package_name|learning plan}}</strong>, will end in about a week. Renewing ahead of time keeps the same mentor and the same class slots reserved.",
      ) +
      h3("Before you renew") +
      ul(
        "Review the latest class reports and assessment results on the dashboard.",
        "Tell us if you would like to add a subject, change the number of classes or adjust timings.",
      ) +
      p("Reply to this email if you would like {{assigned_counsellor|your counsellor}} to recommend the best plan for the next term.") +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "Renew plan",
    ctaUrl: `${SITE}/student/plans`,
  },
  {
    name: "Student | Monthly progress update",
    category: "Progress",
    purpose: "SERVICE",
    subject: "{{student_name|Your child}}'s monthly learning update is ready",
    previewText: "Class reports, assessment results and your mentor's notes for the month.",
    header: "Monthly learning update",
    bodyHtml:
      p("Dear {{parent_name|Parent}},") +
      p(
        "{{student_name|Your child}}'s learning update for this month is now available on the dashboard. It brings together class reports, assessment results and notes from the mentor.",
      ) +
      h3("What to look for") +
      ul(
        "Topics completed this month and the ones planned next.",
        "Assessment scores and how they compare with earlier attempts.",
        "Your mentor's suggestions for practice at home.",
      ) +
      p("If you would like to discuss the update, reply to this email and we will arrange a short call with the mentor.") +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "View progress",
    ctaUrl: `${SITE}/student/progress`,
  },
  {
    name: "Student | Schedule announcement",
    category: "Announcement",
    purpose: "SERVICE",
    subject: "Important update about your class schedule",
    previewText: "Please read this short update about upcoming classes.",
    header: "Class schedule update",
    bodyHtml:
      p("Dear {{student_name|Student}},") +
      p("We would like to inform you about an upcoming change to the class schedule.") +
      p("[Describe the change here, including the dates affected and what students need to do.]") +
      p("Your updated timetable is always available on the dashboard. If the change does not work for you, reply to this email and we will help you find an alternative slot.") +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "View my timetable",
    ctaUrl: `${SITE}/student/calendar`,
  },
  {
    name: "Student | Exam preparation support",
    category: "Newsletter",
    purpose: "MARKETING",
    subject: "Exam season planning for {{student_name|your child}}",
    previewText: "Extra revision classes and a focused plan for the weeks before exams.",
    header: "Planning for the exam season",
    bodyHtml:
      p("Dear {{parent_name|Parent}},") +
      p(
        "With exams approaching, a focused revision plan can make a real difference. Our mentors can add revision classes for {{student_name|your child}}, built around the {{board|school}} syllabus and the topics that need the most attention.",
      ) +
      ul(
        "Topic-wise revision based on recent assessment results.",
        "Timed practice papers with detailed feedback.",
        "Doubt-clearing sessions in the final week.",
      ) +
      p("Reply to this email to add revision classes to the current plan.") +
      signoff(),
    footer: FOOTER_STUDENTS,
    ctaLabel: "Explore plans",
    ctaUrl: `${SITE}/student/plans`,
  },

  // ----- Teacher pipeline -------------------------------------------------
  {
    name: "Teacher | Application received",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "We have received your interest in teaching with {{company_name|Remedial One}}",
    previewText: "Thank you for applying. Here is how our selection process works.",
    header: "Thank you for your interest",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p(
        "Thank you for your interest in teaching with {{company_name|Remedial One}}. We are building a team of mentors who care about each student's progress, and we are glad you would like to be part of it.",
      ) +
      h3("Our selection process") +
      ul(
        "<strong>Application form:</strong> your qualifications, subjects and teaching experience.",
        "<strong>Documents:</strong> identity proof and qualification certificates for verification.",
        "<strong>Counseling call:</strong> a conversation about our teaching approach and your availability.",
        "<strong>Demo class and assessment:</strong> a short teaching demo reviewed by our academic team.",
        "<strong>Verification and onboarding:</strong> account setup and your first student allocation.",
      ) +
      p("We will guide you through each step by email. You do not need to do anything right now.") +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
  },
  {
    name: "Teacher | Application form reminder",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Reminder: complete your teacher application",
    previewText: "Your application form is waiting. It takes about 10 minutes.",
    header: "Your application is waiting",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p(
        "We recently sent you the link to our teacher application form, and it has not been submitted yet. The form takes about 10 minutes, and we cannot move your application forward until it is complete.",
      ) +
      p("Please use the link from our earlier email. If you cannot find it, or the link has expired, reply to this email and we will send a fresh one.") +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
  },
  {
    name: "Teacher | Documents pending",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Action needed: upload your documents for verification",
    previewText: "We need a few documents to continue reviewing your application.",
    header: "A few documents are pending",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p("Thank you for submitting your application. To continue with the review, we need the following documents:") +
      ul(
        "A government-issued photo identity proof.",
        "Your highest qualification certificate or mark sheet.",
        "Any teaching or training certificates you would like us to consider.",
      ) +
      p("Clear photos or PDF scans are fine. Please make sure all details are readable. Reply to this email if you need help uploading them.") +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
    ctaLabel: "Continue application",
    ctaUrl: `${SITE}/mentor/onboarding`,
  },
  {
    name: "Teacher | Application under review",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Your application is under review",
    previewText: "Our academic team is reviewing your profile. Here is what to expect.",
    header: "Your application is under review",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p(
        "Thank you for completing your application. Our academic team is now reviewing your profile, qualifications and subject preferences.",
      ) +
      p(
        "The review usually takes two to four working days. If your profile is shortlisted, we will contact you to schedule a counseling call and a demo class.",
      ) +
      p("There is nothing you need to do right now. We appreciate your patience.") +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
  },
  {
    name: "Teacher | Demo class preparation",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Preparing for your teaching demo",
    previewText: "What our academic team looks for, and how to prepare.",
    header: "Preparing for your teaching demo",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p(
        "Congratulations on moving to the demo stage. The demo is a short class in which you teach a topic as you would to a student one-to-one. The schedule and joining link are shared separately.",
      ) +
      h3("What our reviewers look for") +
      ul(
        "Clear explanation of concepts, starting from what the student already knows.",
        "Checking understanding with questions, rather than only lecturing.",
        "Patient handling of mistakes and confusion.",
        "Good use of the online whiteboard and a well-structured close to the class.",
      ) +
      h3("Technical checklist") +
      ul(
        "A laptop with a working webcam and a headset or clear microphone.",
        "A stable internet connection and a quiet, well-lit space.",
        "A writing tablet or stylus if you have one. It is helpful but not required.",
      ) +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
  },
  {
    name: "Teacher | Assessment pending",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Reminder: complete your subject assessment",
    previewText: "Your subject assessment is the next step towards onboarding.",
    header: "Your assessment is pending",
    bodyHtml:
      p("Dear {{teacher_name|Teacher}},") +
      p(
        "You are one step closer to joining us. The next step is a short subject assessment, which helps us match you with the right students and classes.",
      ) +
      ul(
        "Set aside uninterrupted time in a quiet place.",
        "Answer independently. The results are used only for subject matching.",
        "Reply to this email if you face any technical issue.",
      ) +
      signoff("Recruitment Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_TEACHERS,
    ctaLabel: "Continue onboarding",
    ctaUrl: `${SITE}/mentor/onboarding`,
  },

  // ----- Onboarded mentors -------------------------------------------------
  {
    name: "Mentor | Welcome and first steps",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "Welcome to the {{company_name|Remedial One}} mentor team",
    previewText: "Your first steps on the platform, before your first student is assigned.",
    header: "Welcome to the mentor team",
    bodyHtml:
      p("Dear {{teacher_name|Mentor}},") +
      p("Welcome to {{company_name|Remedial One}}. We are delighted to have you on the team. Here are a few steps to complete before your first class.") +
      h3("Your first steps") +
      ul(
        "<strong>Complete your profile:</strong> a clear photo, subjects and a short introduction help parents feel confident.",
        "<strong>Set your availability:</strong> keep your weekly slots up to date so we can assign students who fit your schedule.",
        "<strong>Explore the classroom:</strong> try the whiteboard, notes sharing and class reports before your first session.",
        "<strong>Read the class guidelines:</strong> punctuality, class reports within 24 hours, and respectful communication with families.",
      ) +
      p("Your mentor ID is <strong>{{teacher_id|shown on your dashboard}}</strong>. Please quote it whenever you contact our team.") +
      helpLine +
      signoff("Academic Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_MENTORS,
    ctaLabel: "Open mentor dashboard",
    ctaUrl: `${SITE}/mentor/dashboard`,
  },
  {
    name: "Mentor | First-week check-in",
    category: "Onboarding",
    purpose: "SERVICE",
    subject: "How is your first week going, {{teacher_name|there}}?",
    previewText: "A quick check-in from the academic team, and where to find help.",
    header: "Your first-week check-in",
    bodyHtml:
      p("Dear {{teacher_name|Mentor}},") +
      p("You have now been with us for about a week, and we wanted to check how things are going.") +
      ul(
        "Is your profile complete and your availability up to date?",
        "Have you had a chance to try the classroom tools?",
        "Is there anything about the platform or our process that is unclear?",
      ) +
      p("Reply to this email with any questions or feedback. Our academic team reads every response and will get back to you.") +
      signoff("Academic Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_MENTORS,
    ctaLabel: "Update availability",
    ctaUrl: `${SITE}/mentor/profile`,
  },
  {
    name: "Mentor | Monthly update",
    category: "Announcement",
    purpose: "SERVICE",
    subject: "Mentor update for this month",
    previewText: "Platform updates, reminders and recognition from the academic team.",
    header: "Monthly mentor update",
    bodyHtml:
      p("Dear {{teacher_name|Mentor}},") +
      p("Here is this month's update from the academic team.") +
      h3("Platform updates") +
      p("[Add new features or changes to the platform here.]") +
      h3("Reminders") +
      ul(
        "Submit class reports within 24 hours of each class.",
        "Keep your availability current so new students can be assigned to you.",
        "Mark leave in advance so families can be informed in time.",
      ) +
      p("Thank you for the care you bring to every class.") +
      signoff("Academic Team<br>{{company_name|Remedial One}}"),
    footer: FOOTER_MENTORS,
    ctaLabel: "Open mentor dashboard",
    ctaUrl: `${SITE}/mentor/dashboard`,
  },
];

// ---------------------------------------------------------------------------
// WhatsApp templates (submitted to Meta for approval from the Templates tab)
// ---------------------------------------------------------------------------

const WA_FOOTER = "Remedial One";

export const STARTER_WHATSAPP_TEMPLATES: StarterWhatsAppTemplate[] = [
  {
    name: "lead_enquiry_acknowledgement",
    category: "UTILITY",
    language: "en",
    recipientType: "LEADS",
    headerType: "TEXT",
    headerText: "Enquiry received",
    body:
      "Hello {{lead_name}},\n\nThank you for contacting Remedial One about one-to-one learning for {{student_name}}. A learning counsellor will call you shortly to understand your child's needs and suggest the right plan.\n\nYou can reply to this message at any time with a convenient time to talk.",
    footer: WA_FOOTER,
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "lead_demo_invitation",
    category: "MARKETING",
    language: "en",
    recipientType: "LEADS",
    headerType: "TEXT",
    headerText: "Try a one-to-one demo class",
    body:
      "Hello {{lead_name}},\n\nWe would like to invite {{student_name}} to a demo class with one of our mentors. The class focuses on a topic your child finds difficult and ends with honest feedback and a recommended plan.\n\nReply with a convenient day and time, and we will set it up.",
    footer: WA_FOOTER,
    buttons: [{ type: "QUICK_REPLY", text: "Book a demo" }, { type: "QUICK_REPLY", text: "Call me" }],
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "lead_demo_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "LEADS",
    headerType: "TEXT",
    headerText: "Demo class reminder",
    body:
      "Hello {{lead_name}},\n\nThis is a reminder that {{student_name}}'s demo class is scheduled on {{demo_date}} at {{demo_time}}.\n\nPlease join a few minutes early using the link shared in your booking confirmation, with a notebook and the school textbook ready.",
    footer: WA_FOOTER,
    buttons: [{ type: "QUICK_REPLY", text: "I will join" }, { type: "QUICK_REPLY", text: "Need to reschedule" }],
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav", demo_date: "12 Dec 2026", demo_time: "5:00 pm IST" },
  },
  {
    name: "lead_demo_payment_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "LEADS",
    headerType: "NONE",
    body:
      "Hello {{lead_name}},\n\nThe demo class slot for {{student_name}} is reserved, but the booking payment is still pending. Once it is complete, we will confirm the slot and share the joining link.\n\nReply to this message if you need any help.",
    footer: WA_FOOTER,
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "lead_post_demo_followup",
    category: "MARKETING",
    language: "en",
    recipientType: "LEADS",
    headerType: "TEXT",
    headerText: "Thank you for attending",
    body:
      "Hello {{lead_name}},\n\nThank you for attending the demo class. We hope {{student_name}} found it useful.\n\nOur counsellor will share the mentor's feedback and a recommended learning plan. Reply to this message if you would like to discuss it today.",
    footer: WA_FOOTER,
    buttons: [{ type: "URL", text: "View learning plans", url: `${SITE}/online-tuition` }],
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "lead_enrollment_payment_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "LEADS",
    headerType: "NONE",
    body:
      "Hello {{lead_name}},\n\nThank you for choosing a learning plan for {{student_name}}. The enrollment payment is still pending. As soon as it is complete, we will confirm the mentor and share the class timetable.\n\nReply to this message if you need a fresh payment link.",
    footer: WA_FOOTER,
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "lead_reengagement",
    category: "MARKETING",
    language: "en",
    recipientType: "LEADS",
    headerType: "NONE",
    body:
      "Hello {{lead_name}},\n\nIt has been a while since we spoke about {{student_name}}'s learning. If a new term or upcoming exams have changed your plans, we would be glad to help with a fresh counselling call.\n\nReply to this message to pick a time.",
    footer: WA_FOOTER,
    buttons: [{ type: "QUICK_REPLY", text: "Yes, call me" }, { type: "QUICK_REPLY", text: "Not now" }],
    variableExamples: { lead_name: "Priya Sharma", student_name: "Aarav" },
  },
  {
    name: "student_welcome",
    category: "UTILITY",
    language: "en",
    recipientType: "STUDENTS",
    headerType: "TEXT",
    headerText: "Welcome to Remedial One",
    body:
      "Hello {{student_name}},\n\nWelcome to Remedial One. Your classes, homework, notes and progress reports are all available on your dashboard.\n\nPlease join each class a few minutes early. For any help, reply to this message.",
    footer: WA_FOOTER,
    buttons: [{ type: "URL", text: "Open dashboard", url: `${SITE}/student/dashboard` }],
    variableExamples: { student_name: "Aarav" },
  },
  {
    name: "student_fee_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "STUDENTS",
    headerType: "TEXT",
    headerText: "Payment reminder",
    body:
      "Hello,\n\nA payment of {{fee_amount}} is pending for {{student_name}}'s plan, {{package_name}}.\n\nYou can pay securely here: {{payment_link}}\n\nIf you have already paid, please ignore this message.",
    footer: WA_FOOTER,
    variableExamples: { fee_amount: "₹4,800", student_name: "Aarav", package_name: "Maths, 24 classes", payment_link: "https://rzp.io/l/abc123" },
  },
  {
    name: "student_renewal_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "STUDENTS",
    headerType: "TEXT",
    headerText: "Plan renewal reminder",
    body:
      "Hello,\n\n{{student_name}}'s plan, {{package_name}}, will end in about a week. Renew in advance to keep the same mentor and class slots reserved.\n\nReply to this message if you would like to change subjects or class frequency.",
    footer: WA_FOOTER,
    buttons: [{ type: "URL", text: "Renew plan", url: `${SITE}/student/plans` }],
    variableExamples: { student_name: "Aarav", package_name: "Maths, 24 classes" },
  },
  {
    name: "teacher_application_received",
    category: "UTILITY",
    language: "en",
    recipientType: "TEACHER_LEADS",
    headerType: "TEXT",
    headerText: "Application received",
    body:
      "Hello {{teacher_name}},\n\nThank you for your interest in teaching with Remedial One. Our recruitment team will guide you through the next steps: application form, documents, counseling call, demo class and verification.\n\nWe will keep you updated at every stage.",
    footer: WA_FOOTER,
    variableExamples: { teacher_name: "Meera Iyer" },
  },
  {
    name: "teacher_application_reminder",
    category: "UTILITY",
    language: "en",
    recipientType: "TEACHER_LEADS",
    headerType: "NONE",
    body:
      "Hello {{teacher_name}},\n\nThis is a reminder to complete your Remedial One teacher application. It takes about 10 minutes, and we cannot move your application forward until it is submitted.\n\nReply to this message if you need a fresh link.",
    footer: WA_FOOTER,
    variableExamples: { teacher_name: "Meera Iyer" },
  },
  {
    name: "teacher_documents_pending",
    category: "UTILITY",
    language: "en",
    recipientType: "TEACHER_ONBOARDING",
    headerType: "TEXT",
    headerText: "Documents pending",
    body:
      "Hello {{teacher_name}},\n\nTo continue reviewing your application, please upload a photo identity proof and your qualification certificates.\n\nClear photos or PDF scans are fine. Reply to this message if you need help.",
    footer: WA_FOOTER,
    buttons: [{ type: "URL", text: "Upload documents", url: `${SITE}/mentor/onboarding` }],
    variableExamples: { teacher_name: "Meera Iyer" },
  },
  {
    name: "mentor_welcome",
    category: "UTILITY",
    language: "en",
    recipientType: "TEACHERS",
    headerType: "TEXT",
    headerText: "Welcome to the mentor team",
    body:
      "Hello {{teacher_name}},\n\nWelcome to Remedial One. Please complete your profile and set your weekly availability so we can assign students who fit your schedule.\n\nYour mentor ID is {{teacher_id}}. Please quote it whenever you contact our team.",
    footer: WA_FOOTER,
    buttons: [{ type: "URL", text: "Open dashboard", url: `${SITE}/mentor/dashboard` }],
    variableExamples: { teacher_name: "Meera Iyer", teacher_id: "M012" },
  },
];

// ---------------------------------------------------------------------------
// Automations (installed as DRAFT; an admin reviews and activates each one)
// ---------------------------------------------------------------------------

const leadStageIn = (...stages: string[]): FilterGroup => ({ combinator: "AND", rules: [{ field: "stage", op: "in", value: stages }] });
const EARLY_LEAD_STAGES = ["NEW_INQUIRY", "ASSIGNED", "CONTACTED", "COUNSELLING", "REQUIREMENTS_COLLECTED", "EBOOK_DOWNLOADED"];
const stillEarlyNoDemo: FilterGroup = {
  combinator: "AND",
  rules: [
    { field: "stage", op: "in", value: EARLY_LEAD_STAGES },
    { field: "has_demo", op: "is_false" },
  ],
};
const teacherStatusIn = (...statuses: string[]): FilterGroup => ({ combinator: "AND", rules: [{ field: "status", op: "in", value: statuses }] });

export const STARTER_AUTOMATIONS: StarterAutomation[] = [
  // ----- Leads ------------------------------------------------------------
  {
    name: "Leads | New enquiry nurture",
    description:
      "For every new lead: day 1 explains how one-to-one learning works, day 3 invites a demo class, day 7 sends a final check-in. Each step only goes out while the lead is still in an early stage with no demo booked, so it stops automatically once the counsellor makes progress.",
    audience: "LEADS",
    trigger: "CONTACT_CREATED",
    purpose: "MARKETING",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: stillEarlyNoDemo, trueKey: "send_how", falseKey: null },
      { key: "send_how", type: "SEND_EMAIL", template: "Lead | How one-to-one learning works", nextKey: "wait_2" },
      { key: "wait_2", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "check_2" },
      { key: "check_2", type: "CONDITION", condition: stillEarlyNoDemo, trueKey: "send_demo", falseKey: null },
      { key: "send_demo", type: "SEND_EMAIL", template: "Lead | Invitation to book a demo class", nextKey: "wait_3" },
      { key: "wait_3", type: "WAIT", waitMinutes: 4 * DAY, nextKey: "check_3" },
      { key: "check_3", type: "CONDITION", condition: stillEarlyNoDemo, trueKey: "send_final", falseKey: null },
      { key: "send_final", type: "SEND_EMAIL", template: "Lead | Final check-in", nextKey: null },
    ],
  },
  {
    name: "Leads | Demo booked preparation",
    description: "When a demo class is booked, sends a preparation checklist (device, connection, materials). The booking confirmation with the joining link is already sent by the system.",
    audience: "LEADS",
    trigger: "DEMO_BOOKED",
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 30, nextKey: "send_prep" },
      { key: "send_prep", type: "SEND_EMAIL", template: "Lead | Demo class preparation guide", nextKey: null },
    ],
  },
  {
    name: "Leads | Demo payment pending reminder",
    description: "When a lead moves to Demo payment pending, waits 1 day and sends a reminder only if the payment is still pending.",
    audience: "LEADS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "DEMO_PAYMENT_PENDING" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: leadStageIn("DEMO_PAYMENT_PENDING"), trueKey: "send_reminder", falseKey: null },
      { key: "send_reminder", type: "SEND_EMAIL", template: "Lead | Demo payment reminder", nextKey: null },
    ],
  },
  {
    name: "Leads | Post-demo conversion",
    description:
      "When a demo is marked completed: 3 hours later sends next steps, then 3 days later a plan reminder if the lead has not converted or been marked lost.",
    audience: "LEADS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "DEMO_COMPLETED" },
    purpose: "MARKETING",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 3 * HOUR, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: leadStageIn("DEMO_COMPLETED"), trueKey: "send_next", falseKey: null },
      { key: "send_next", type: "SEND_EMAIL", template: "Lead | After the demo: next steps", nextKey: "wait_2" },
      { key: "wait_2", type: "WAIT", waitMinutes: 3 * DAY, nextKey: "check_2" },
      { key: "check_2", type: "CONDITION", condition: leadStageIn("DEMO_COMPLETED", "PACKAGE_SELECTED"), trueKey: "send_plan", falseKey: null },
      { key: "send_plan", type: "SEND_EMAIL", template: "Lead | Choose a learning plan reminder", nextKey: null },
    ],
  },
  {
    name: "Leads | Enrollment payment pending",
    description: "When a lead moves to Payment pending, waits 1 day and sends a reminder only if they have still not converted.",
    audience: "LEADS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "PAYMENT_PENDING" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: leadStageIn("PAYMENT_PENDING"), trueKey: "send_reminder", falseKey: null },
      { key: "send_reminder", type: "SEND_EMAIL", template: "Lead | Enrollment payment reminder", nextKey: null },
    ],
  },
  {
    name: "Leads | Study resource follow-up",
    description: "When a lead downloads the e-book, sends usage tips one day later and offers a counselling call, unless they have already moved further in the pipeline.",
    audience: "LEADS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "EBOOK_DOWNLOADED" },
    purpose: "MARKETING",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: leadStageIn("EBOOK_DOWNLOADED"), trueKey: "send_tips", falseKey: null },
      { key: "send_tips", type: "SEND_EMAIL", template: "Lead | Study resource follow-up", nextKey: null },
    ],
  },
  {
    name: "Leads | Lost lead re-engagement",
    description: "30 days after a lead is marked lost, sends one polite re-engagement email if the lead is still marked lost. No further follow-up.",
    audience: "LEADS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "LOST" },
    purpose: "MARKETING",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 30 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: leadStageIn("LOST"), trueKey: "send_reengage", falseKey: null },
      { key: "send_reengage", type: "SEND_EMAIL", template: "Lead | Re-engagement", nextKey: null },
    ],
  },

  // ----- Students ----------------------------------------------------------
  {
    name: "Students | Onboarding sequence",
    description:
      "After enrollment (the system already sends the enrollment confirmation): day 2 sends a getting-started guide, day 14 a check-in if the account is still active. Goes to the student and linked parents.",
    audience: "STUDENTS",
    trigger: "STUDENT_ENROLLED",
    triggerConfig: { recipientRole: "BOTH" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "send_guide" },
      { key: "send_guide", type: "SEND_EMAIL", template: "Student | Getting started guide", nextKey: "wait_2" },
      { key: "wait_2", type: "WAIT", waitMinutes: 12 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: { combinator: "AND", rules: [{ field: "account_status", op: "in", value: ["ACTIVE"] }] }, trueKey: "send_checkin", falseKey: null },
      { key: "send_checkin", type: "SEND_EMAIL", template: "Student | Two-week check-in", nextKey: null },
    ],
  },
  {
    name: "Students | Payment pending reminders",
    description:
      "When a package is awaiting payment (the payment request itself is sent by the system): reminder after 2 days and a final reminder 3 days later, each only while the payment is still pending.",
    audience: "STUDENTS",
    trigger: "PAYMENT_PENDING",
    triggerConfig: { recipientRole: "BOTH" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: { combinator: "AND", rules: [{ field: "payment_pending", op: "is_true" }] }, trueKey: "send_reminder", falseKey: null },
      { key: "send_reminder", type: "SEND_EMAIL", template: "Student | Fee payment reminder", nextKey: "wait_2" },
      { key: "wait_2", type: "WAIT", waitMinutes: 3 * DAY, nextKey: "check_2" },
      { key: "check_2", type: "CONDITION", condition: { combinator: "AND", rules: [{ field: "payment_pending", op: "is_true" }] }, trueKey: "send_final", falseKey: null },
      { key: "send_final", type: "SEND_EMAIL", template: "Student | Final payment reminder", nextKey: null },
    ],
  },
  {
    name: "Students | Plan renewal reminder",
    description: "7 days before an active package expires, sends a renewal reminder to the student and linked parents. Fires once per package.",
    audience: "STUDENTS",
    trigger: "PACKAGE_RENEWAL_APPROACHING",
    triggerConfig: { daysBefore: 7, recipientRole: "BOTH" },
    purpose: "SERVICE",
    steps: [{ key: "send_renewal", type: "SEND_EMAIL", template: "Student | Plan renewal reminder", nextKey: null }],
  },

  // ----- Teacher pipeline --------------------------------------------------
  {
    name: "Teachers | Application received",
    description: "When a teacher lead or applicant is added, sends a welcome that explains the selection process.",
    audience: "TEACHERS",
    trigger: "TEACHER_REGISTERED",
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 15, nextKey: "send_welcome" },
      { key: "send_welcome", type: "SEND_EMAIL", template: "Teacher | Application received", nextKey: null },
    ],
  },
  {
    name: "Teachers | Application form reminder",
    description: "When the application form is sent, reminds the teacher after 2 days if it is still not submitted.",
    audience: "TEACHERS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "FORM_SENT" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: teacherStatusIn("FORM_SENT"), trueKey: "send_reminder", falseKey: null },
      { key: "send_reminder", type: "SEND_EMAIL", template: "Teacher | Application form reminder", nextKey: null },
    ],
  },
  {
    name: "Teachers | Documents pending",
    description: "When a teacher reaches Documents pending, sends the document list right away and a reminder 2 days later if still pending.",
    audience: "TEACHERS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "DOCUMENTS_PENDING" },
    purpose: "SERVICE",
    steps: [
      { key: "send_docs", type: "SEND_EMAIL", template: "Teacher | Documents pending", nextKey: "wait_1" },
      { key: "wait_1", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: teacherStatusIn("DOCUMENTS_PENDING"), trueKey: "send_docs_again", falseKey: null },
      { key: "send_docs_again", type: "SEND_EMAIL", template: "Teacher | Documents pending", nextKey: null },
    ],
  },
  {
    name: "Teachers | Under review notice",
    description: "When an application moves to Under review, tells the teacher what to expect and how long it takes.",
    audience: "TEACHERS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "UNDER_REVIEW" },
    purpose: "SERVICE",
    steps: [{ key: "send_review", type: "SEND_EMAIL", template: "Teacher | Application under review", nextKey: null }],
  },
  {
    name: "Teachers | Demo preparation",
    description: "When a teacher reaches Demo pending, sends what reviewers look for and a technical checklist. The demo schedule itself is sent by the system.",
    audience: "TEACHERS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "DEMO_PENDING" },
    purpose: "SERVICE",
    steps: [{ key: "send_demo_prep", type: "SEND_EMAIL", template: "Teacher | Demo class preparation", nextKey: null }],
  },
  {
    name: "Teachers | Assessment reminder",
    description: "When a teacher reaches Assessment pending, reminds them after 2 days if the assessment is still not done.",
    audience: "TEACHERS",
    trigger: "STATUS_CHANGED",
    triggerConfig: { toStatus: "ASSESSMENT_PENDING" },
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: 2 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: teacherStatusIn("ASSESSMENT_PENDING"), trueKey: "send_reminder", falseKey: null },
      { key: "send_reminder", type: "SEND_EMAIL", template: "Teacher | Assessment pending", nextKey: null },
    ],
  },

  // ----- Onboarded mentors -------------------------------------------------
  {
    name: "Mentors | Onboarding welcome sequence",
    description: "When a teacher completes onboarding: 1 hour later sends first steps, then a first-week check-in after 7 days if the account is still active.",
    audience: "ONBOARDED_TEACHERS",
    trigger: "TEACHER_ONBOARDED",
    purpose: "SERVICE",
    steps: [
      { key: "wait_1", type: "WAIT", waitMinutes: HOUR, nextKey: "send_welcome" },
      { key: "send_welcome", type: "SEND_EMAIL", template: "Mentor | Welcome and first steps", nextKey: "wait_2" },
      { key: "wait_2", type: "WAIT", waitMinutes: 7 * DAY, nextKey: "check_1" },
      { key: "check_1", type: "CONDITION", condition: { combinator: "AND", rules: [{ field: "account_status", op: "in", value: ["ACTIVE"] }] }, trueKey: "send_checkin", falseKey: null },
      { key: "send_checkin", type: "SEND_EMAIL", template: "Mentor | First-week check-in", nextKey: null },
    ],
  },
];
