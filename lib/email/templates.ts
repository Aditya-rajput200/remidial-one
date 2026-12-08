type EmailTemplate = { subject: string; html: string };

function layout(preheader: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#F5F6F2;font-family:Arial,Helvetica,sans-serif;color:#14161A;">
    <span style="display:none;font-size:1px;color:#F5F6F2;">${preheader}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width:480px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#14161A;padding:20px 28px;">
                <span style="color:#C4EE40;font-weight:700;font-size:16px;">Remedial One</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">${bodyHtml}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function button(label: string, href: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:20px;padding:12px 24px;background:#C4EE40;color:#14161A;font-weight:700;font-size:14px;text-decoration:none;border-radius:999px;">${label}</a>`;
}

// Values below come straight from public, unauthenticated form submissions —
// escape before interpolating into HTML so a "<" or "&" in someone's message
// can't break the table layout (this is an internal notification email, not
// a security boundary, but broken markup would still be an unreadable email).
function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function factRow(label: string, value: string): string {
  return `<tr><td style="padding:6px 8px 6px 0;font-size:13px;color:#6B7280;width:130px;vertical-align:top;white-space:nowrap;">${label}</td><td style="padding:6px 0;font-size:14px;color:#14161A;">${escapeHtml(value)}</td></tr>`;
}

export function verificationEmail(name: string, link: string): EmailTemplate {
  return {
    subject: "Verify your email — Remedial One",
    html: layout(
      "Confirm your email to activate your Remedial One account.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${name},</p>
       <p style="font-size:15px;line-height:1.5;">Welcome to Remedial One. Confirm your email address to activate your account.</p>
       ${button("Verify email", link)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If you didn't create this account, you can ignore this email.</p>`,
    ),
  };
}

export function passwordResetEmail(name: string, link: string): EmailTemplate {
  return {
    subject: "Reset your password — Remedial One",
    html: layout(
      "Reset your Remedial One password.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${name},</p>
       <p style="font-size:15px;line-height:1.5;">We received a request to reset your password. Click below to choose a new one.</p>
       ${button("Reset password", link)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>`,
    ),
  };
}

export function counsellingRequestNotificationEmail(input: {
  parentName: string;
  studentName: string;
  relation: string;
  email: string;
  phone: string;
  classBand?: string;
  focusArea?: string;
  preferredTime?: string;
  message?: string;
  adminUrl: string;
}): EmailTemplate {
  return {
    subject: `New counselling request — ${input.studentName}`,
    html: layout(
      `${input.parentName} requested free counselling for ${input.studentName}.`,
      `<p style="font-size:15px;line-height:1.5;">A new free counselling request came in from the website.</p>
       <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">
         ${factRow("Parent/guardian", input.parentName)}
         ${factRow("Student", input.studentName)}
         ${factRow("Relation", input.relation)}
         ${factRow("Email", input.email)}
         ${factRow("Phone", input.phone)}
         ${input.classBand ? factRow("Class", input.classBand) : ""}
         ${input.focusArea ? factRow("Focus area", input.focusArea) : ""}
         ${input.preferredTime ? factRow("Preferred time", input.preferredTime) : ""}
         ${input.message ? factRow("Message", input.message) : ""}
       </table>
       ${button("View in admin", input.adminUrl)}`,
    ),
  };
}

// Internal alert for the short inline lead form on money pages. Doubles as the
// durable backup record when the CRM webhook is unreachable — so it carries
// every field the CRM would have received.
export function inlineLeadNotificationEmail(input: {
  studentName: string;
  whatsapp: string;
  classLevel: string;
  subject: string;
  board?: string;
  need?: string;
  pageFamily?: string;
  attributionSummary: string;
  crmForwarded: boolean;
}): EmailTemplate {
  return {
    subject: `New inline lead — ${input.studentName}, Class ${input.classLevel} ${input.subject}`,
    html: layout(
      `${input.studentName} asked for a free learning-gap assessment (Class ${input.classLevel} ${input.subject}).`,
      `<p style="font-size:15px;line-height:1.5;">A new lead came in from an inline form on the website.${
        input.crmForwarded ? "" : " <strong>It was NOT delivered to the CRM</strong> — please add it manually."
      }</p>
       <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">
         ${factRow("Name", input.studentName)}
         ${factRow("WhatsApp", input.whatsapp)}
         ${factRow("Class", input.classLevel)}
         ${factRow("Subject", input.subject)}
         ${input.board ? factRow("Board", input.board) : ""}
         ${input.need ? factRow("Need", input.need) : ""}
         ${input.pageFamily ? factRow("Page family", input.pageFamily) : ""}
         ${factRow("Attribution", input.attributionSummary)}
       </table>`,
    ),
  };
}

export function counsellingRequestConfirmationEmail(input: { parentName: string; studentName: string }): EmailTemplate {
  return {
    subject: "We've got your counselling request — Remedial One",
    html: layout(
      `Thanks for requesting free counselling for ${input.studentName}.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${input.parentName},</p>
       <p style="font-size:15px;line-height:1.5;">Thanks for requesting a free counselling call for <strong>${input.studentName}</strong>. Our team will reach out shortly to schedule a time.</p>
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">If this wasn't you, you can safely ignore this email.</p>`,
    ),
  };
}

export function contactMessageNotificationEmail(input: {
  name: string;
  email: string;
  phone?: string;
  reason: string;
  message: string;
  adminUrl: string;
}): EmailTemplate {
  return {
    subject: `New contact message — ${input.name}`,
    html: layout(
      `${input.name} sent a message through the Contact page.`,
      `<p style="font-size:15px;line-height:1.5;">A new message came in from the Contact page.</p>
       <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">
         ${factRow("Name", input.name)}
         ${factRow("Email", input.email)}
         ${input.phone ? factRow("Phone", input.phone) : ""}
         ${factRow("Reason", input.reason)}
         ${factRow("Message", input.message)}
       </table>
       ${button("View in admin", input.adminUrl)}`,
    ),
  };
}

export function noteSharedEmail(input: {
  studentName: string;
  mentorName: string;
  subjectName: string;
  noteTitle: string;
  downloadUrl: string;
}): EmailTemplate {
  return {
    subject: `${input.mentorName} shared a note with you — ${input.subjectName}`,
    html: layout(
      `${input.mentorName} shared "${input.noteTitle}" with you.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${input.studentName},</p>
       <p style="font-size:15px;line-height:1.5;"><strong>${input.mentorName}</strong> shared a new note for your <strong>${input.subjectName}</strong> session:</p>
       <p style="font-size:15px;line-height:1.5;font-weight:600;">${input.noteTitle}</p>
       ${button("Download note", input.downloadUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">You can find all shared notes in your Resources tab.</p>`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Teacher onboarding (Module 1 / Module 15).
// ---------------------------------------------------------------------------

/** Generic in-app-notification email copy. */
export function notificationEmail(input: {
  name: string;
  title: string;
  body?: string;
  actionUrl?: string;
}): EmailTemplate {
  return {
    subject: `${input.title} — Remedial One`,
    html: layout(input.title, [
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>`,
      `<p style="font-size:15px;line-height:1.5;">${escapeHtml(input.title)}</p>`,
      input.body ? `<p style="font-size:15px;line-height:1.5;color:#374151;">${escapeHtml(input.body)}</p>` : "",
      input.actionUrl ? button("Open Remedial One", input.actionUrl) : "",
    ].join("")),
  };
}

/** Sent to staff when a teacher lead comes in from the public form. */
export function teacherLeadNotificationEmail(input: {
  name: string;
  email: string;
  phone: string;
  subjects: string;
  adminUrl: string;
}): EmailTemplate {
  return {
    subject: `New teacher lead — ${input.name}`,
    html: layout(
      `${input.name} applied to teach on Remedial One.`,
      `<p style="font-size:15px;line-height:1.5;">A new teacher lead came in from the "Become a Mentor" page.</p>
       <table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">
         ${factRow("Name", input.name)}
         ${factRow("Email", input.email)}
         ${factRow("Phone", input.phone)}
         ${factRow("Subjects", input.subjects)}
       </table>
       ${button("Review in admin", input.adminUrl)}`,
    ),
  };
}

/** The prefilled no-login application link, generated from the admin Leads page. */
export function teacherApplicationLinkEmail(input: { name: string; applicationUrl: string }): EmailTemplate {
  return {
    subject: "Complete your Remedial One teacher application",
    html: layout(
      "Your teacher application form is ready.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Thanks for speaking with our team. Use the link below to complete your application — your academic and teaching details, working preference, and documents (Aadhaar, PAN, profile photo). No login needed; your progress is saved as you go.</p>
       ${button("Open your application", input.applicationUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This private link expires in 30 days. If it lapses, ask us for a new one.</p>`,
    ),
  };
}

export function teacherCounselingScheduledEmail(input: { name: string; when: string; mode?: string }): EmailTemplate {
  return {
    subject: "Your Remedial One counseling call is scheduled",
    html: layout(
      "Your counseling call is scheduled.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Your onboarding counseling call is scheduled for <strong>${escapeHtml(input.when)}</strong>${input.mode ? ` (${escapeHtml(input.mode)})` : ""}.</p>`,
    ),
  };
}

/**
 * The join link is our own classroom (/demo-room/<signed token>), not Google
 * Meet — the applicant teaches in the same environment real classes use.
 */
export function teacherDemoScheduledEmail(input: {
  name: string;
  when: string;
  joinUrl: string;
  subject?: string | null;
  gradeLabel?: string | null;
  topic?: string | null;
  durationMinutes?: number | null;
  reminder?: boolean;
  /** The time changed — say so up front; the join link stays the same. */
  rescheduled?: boolean;
}): EmailTemplate {
  const details = [
    input.subject ? `<tr><td style="padding:4px 0;color:#6B7280;">Subject</td><td style="padding:4px 0;text-align:right;"><strong>${escapeHtml(input.subject)}</strong></td></tr>` : "",
    input.gradeLabel ? `<tr><td style="padding:4px 0;color:#6B7280;">Class</td><td style="padding:4px 0;text-align:right;"><strong>${escapeHtml(input.gradeLabel)}</strong></td></tr>` : "",
    input.topic ? `<tr><td style="padding:4px 0;color:#6B7280;">Topic</td><td style="padding:4px 0;text-align:right;"><strong>${escapeHtml(input.topic)}</strong></td></tr>` : "",
    input.durationMinutes ? `<tr><td style="padding:4px 0;color:#6B7280;">Duration</td><td style="padding:4px 0;text-align:right;"><strong>${input.durationMinutes} min</strong></td></tr>` : "",
  ].join("");
  return {
    subject: input.rescheduled
      ? "Your Remedial One demo class has been rescheduled"
      : input.reminder
        ? "Reminder: your Remedial One demo class link"
        : "Your Remedial One demo class is scheduled",
    html: layout(
      input.rescheduled ? "Your demo class has a new time." : "Your demo class is scheduled — join from our online classroom.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">${input.rescheduled ? "Your demo class has been <strong>rescheduled</strong>. The new time is" : "Your demo class is scheduled for"} <strong>${escapeHtml(input.when)}</strong> (IST). You'll teach it live in the Remedial One online classroom — the same one our students use — while our team joins to evaluate.</p>
       ${details ? `<table role="presentation" width="100%" style="margin-top:8px;font-size:14px;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;">${details}</table>` : ""}
       ${button("Join the demo classroom", input.joinUrl)}
       <p style="margin-top:20px;font-size:13px;line-height:1.5;color:#374151;"><strong>Before you join:</strong></p>
       <ul style="margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.6;color:#374151;">
         <li>Use a laptop/desktop with Chrome or Edge — no app or Google account needed.</li>
         <li>Allow camera and microphone when the browser asks. You can test both before entering.</li>
         <li>The room opens 15 minutes before the start time. It has the same whiteboard our classes use — you can write, draw and add your PDF or images to it — and you can share your screen for slides.</li>
       </ul>
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">This link is personal to you — please don't forward it. If the button doesn't work, paste this into your browser:<br/><span style="word-break:break-all;">${escapeHtml(input.joinUrl)}</span></p>`,
    ),
  };
}

export function teacherDemoCancelledEmail(input: { name: string; when: string }): EmailTemplate {
  return {
    subject: "Your Remedial One demo class has been cancelled",
    html: layout(
      "Your demo class has been cancelled.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Your demo class planned for <strong>${escapeHtml(input.when)}</strong> (IST) has been cancelled, and its classroom link no longer works. Our team will be in touch to arrange a new time.</p>`,
    ),
  };
}

export function teacherApprovedEmail(input: { name: string; setPasswordUrl: string }): EmailTemplate {
  return {
    subject: "You're approved to teach on Remedial One 🎉",
    html: layout(
      "Your teacher application has been approved.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Congratulations — your application has been approved. Set a password to sign in; your teacher dashboard is unlocked once you do. Then finish your profile and set your availability to start getting students.</p>
       ${button("Set your password", input.setPasswordUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If it lapses, use "Forgot password" on the login page.</p>`,
    ),
  };
}

export function teacherRejectedEmail(input: { name: string; reason: string }): EmailTemplate {
  return {
    subject: "Update on your Remedial One teacher application",
    html: layout(
      "An update on your teacher application.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Thank you for your interest in teaching on Remedial One. After review, we're not able to move forward with your application at this time.</p>
       <p style="font-size:15px;line-height:1.5;color:#374151;">${escapeHtml(input.reason)}</p>`,
    ),
  };
}

// Sent when the internal CRM (see Crm/my-app) provisions a student account
// here after a lead is enrolled — see app/api/integrations/crm/students.
export function studentAccountReadyEmail(input: { name: string; setPasswordUrl: string }): EmailTemplate {
  return {
    subject: "Your Remedial One student account is ready",
    html: layout(
      "Set a password to access your student dashboard.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Your enrollment is confirmed and your student account is ready. Set a password to sign in and see your sessions, mentor, and progress.</p>
       ${button("Set your password", input.setPasswordUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If it lapses, use "Forgot password" on the login page.</p>`,
    ),
  };
}

export function teacherCorrectionEmail(input: { name: string; reason: string; onboardingUrl: string }): EmailTemplate {
  return {
    subject: "Action needed on your Remedial One teacher application",
    html: layout(
      "We need a few changes to your application.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Our team reviewed your application and needs a few updates before we can proceed:</p>
       <p style="font-size:15px;line-height:1.5;color:#374151;">${escapeHtml(input.reason)}</p>
       ${button("Update your application", input.onboardingUrl)}`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Student onboarding + teacher assignment (Phase 3 — see
// docs/enhancement-audit-and-plan.md). Sent by lib/students/onboarding.ts.
// ---------------------------------------------------------------------------

// A parent account provisioned during student onboarding. The parent never
// self-registers (it would be a way onto a minor's records), so this set-password
// link is their first and only route in.
export function parentAccountReadyEmail(input: {
  parentName: string;
  studentName: string;
  setPasswordUrl: string;
}): EmailTemplate {
  return {
    subject: `Track ${input.studentName}'s classes — Remedial One`,
    html: layout(
      `Set a password to follow ${input.studentName}'s classes and payments.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">We've linked your account to <strong>${escapeHtml(input.studentName)}</strong>. Set a password to see their classes, attendance, test results, progress reports, and payment status.</p>
       ${button("Set your password", input.setPasswordUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If it lapses, use "Forgot password" on the login page.</p>`,
    ),
  };
}

// Tells a teacher they now own a subject for a student. Deliberately carries
// no contact details for the student — the teacher sees those in their own
// dashboard, behind their login.
export function teacherAssignedEmail(input: {
  teacherName: string;
  studentName: string;
  subjectName: string;
  gradeLabel?: string;
  goals?: string;
  dashboardUrl: string;
}): EmailTemplate {
  return {
    subject: `New student assigned: ${input.studentName} (${input.subjectName})`,
    html: layout(
      `You've been assigned ${input.studentName} for ${input.subjectName}.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.teacherName)},</p>
       <p style="font-size:15px;line-height:1.5;">You've been assigned a new student. Classes will be scheduled by their counsellor and will appear on your dashboard.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Student", input.studentName)}
         ${factRow("Subject", input.subjectName)}
         ${input.gradeLabel ? factRow("Class", input.gradeLabel) : ""}
         ${input.goals ? factRow("Goals", input.goals) : ""}
       </table>
       ${button("Open your dashboard", input.dashboardUrl)}`,
    ),
  };
}

// Sent to the student once onboarding completes. Covers both the "account just
// created" case (setPasswordUrl present) and an existing account being enrolled.
export function studentOnboardedEmail(input: {
  studentName: string;
  subjects: string[];
  setPasswordUrl?: string;
  dashboardUrl: string;
}): EmailTemplate {
  const subjectLine = input.subjects.length > 0 ? input.subjects.join(", ") : "your subjects";
  return {
    subject: "You're enrolled — Remedial One",
    html: layout(
      `Your enrollment for ${subjectLine} is confirmed.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.studentName)},</p>
       <p style="font-size:15px;line-height:1.5;">Your enrollment is confirmed${input.subjects.length > 0 ? ` for <strong>${escapeHtml(subjectLine)}</strong>` : ""}. Your counsellor will schedule your classes and you'll get an email for each one with a join link.</p>
       ${
         input.setPasswordUrl
           ? `${button("Set your password", input.setPasswordUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If it lapses, use "Forgot password" on the login page.</p>`
           : button("Open your dashboard", input.dashboardUrl)
       }`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Class scheduling (Phase 5 — see docs/enhancement-audit-and-plan.md). Sent by
// lib/classes/scheduling.ts. The automated *reminders* (24h and 15-minute)
// land in Phase 7 with the scheduled-notification queue; these three go out
// synchronously when a counsellor changes the schedule.
// ---------------------------------------------------------------------------

type ClassEmailFacts = {
  studentName: string;
  subjectName: string;
  teacherName: string;
  when: string;
  durationMinutes: number;
  gradeLabel?: string | null;
};

function classFactRows(facts: ClassEmailFacts): string {
  return `${factRow("Student", facts.studentName)}
       ${factRow("Subject", facts.subjectName)}
       ${facts.gradeLabel ? factRow("Class", facts.gradeLabel) : ""}
       ${factRow("Teacher", facts.teacherName)}
       ${factRow("When", facts.when)}
       ${factRow("Duration", `${facts.durationMinutes} minutes`)}`;
}

export function classScheduledEmail(
  input: ClassEmailFacts & { joinUrl: string; forTeacher?: boolean },
): EmailTemplate {
  return {
    subject: `Class scheduled: ${input.subjectName} — ${input.when}`,
    html: layout(
      `${input.subjectName} with ${input.forTeacher ? input.studentName : input.teacherName} on ${input.when}.`,
      `<p style="font-size:15px;line-height:1.5;">${
        input.forTeacher
          ? `A class has been scheduled with <strong>${escapeHtml(input.studentName)}</strong>.`
          : "A class has been scheduled."
      }</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${classFactRows(input)}
       </table>
       ${button("Join the class", input.joinUrl)}
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">The join button only works for the assigned student and teacher, signed in to their own account, around the scheduled time. Forwarding this email does not give anyone else access.</p>`,
    ),
  };
}

export function classRescheduledEmail(
  input: ClassEmailFacts & { previousWhen: string; joinUrl: string; reason?: string | null; forTeacher?: boolean },
): EmailTemplate {
  return {
    subject: `Class moved: ${input.subjectName} — now ${input.when}`,
    html: layout(
      `${input.subjectName} has moved to ${input.when}.`,
      `<p style="font-size:15px;line-height:1.5;">This class has been rescheduled. The earlier slot (${escapeHtml(
        input.previousWhen,
      )}) no longer applies, and any join link from it has stopped working.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${classFactRows(input)}
         ${input.reason ? factRow("Reason", input.reason) : ""}
       </table>
       ${button("Join at the new time", input.joinUrl)}`,
    ),
  };
}

export function classCancelledEmail(
  input: Omit<ClassEmailFacts, "durationMinutes"> & { reason?: string | null },
): EmailTemplate {
  return {
    subject: `Class cancelled: ${input.subjectName} — ${input.when}`,
    html: layout(
      `${input.subjectName} on ${input.when} has been cancelled.`,
      `<p style="font-size:15px;line-height:1.5;">This class has been cancelled and its join link no longer works.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Student", input.studentName)}
         ${factRow("Subject", input.subjectName)}
         ${factRow("Teacher", input.teacherName)}
         ${factRow("Was", input.when)}
         ${input.reason ? factRow("Reason", input.reason) : ""}
       </table>
       <p style="margin-top:20px;font-size:14px;line-height:1.5;">Your counsellor will be in touch about a replacement class. The class has not been deducted from your package.</p>`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Packages and advance payment (Phase 4 — see
// docs/enhancement-audit-and-plan.md). Sent by lib/payments/packages.ts.
// ---------------------------------------------------------------------------

export function paymentRequestEmail(input: {
  parentName: string;
  studentName: string;
  packageName: string;
  classCount: number;
  amount: string;
  dueDate?: string | null;
  payUrl: string;
  subjects: string[];
  testMode: boolean;
}): EmailTemplate {
  return {
    subject: `Payment request: ${input.packageName} for ${input.studentName}`,
    html: layout(
      `${input.amount} for ${input.studentName}'s ${input.packageName}.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">Here's the payment request for <strong>${escapeHtml(
         input.studentName,
       )}</strong>'s learning package. Classes are scheduled once the payment is confirmed.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Package", input.packageName)}
         ${factRow("Classes", String(input.classCount))}
         ${input.subjects.length > 0 ? factRow("Subjects", input.subjects.join(", ")) : ""}
         ${factRow("Amount", input.amount)}
         ${input.dueDate ? factRow("Pay by", input.dueDate) : ""}
       </table>
       ${button("Pay securely", input.payUrl)}
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">Payment is handled by Razorpay on their own secure page — Remedial One never sees or stores your card details. ${
         input.testMode
           ? "<strong>This is a test-mode payment request: no real money will be taken.</strong>"
           : ""
       }</p>`,
    ),
  };
}

export function paymentReceivedEmail(input: {
  parentName: string;
  studentName: string;
  packageName: string;
  classCount: number;
  amount: string;
  invoiceNumber: string;
  receiptUrl: string;
  validUntil?: string | null;
}): EmailTemplate {
  return {
    subject: `Payment received — ${input.packageName} is active`,
    html: layout(
      `${input.amount} received. ${input.studentName}'s classes can now be scheduled.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">We've received your payment and <strong>${escapeHtml(
         input.packageName,
       )}</strong> is now active. Your counsellor will schedule ${escapeHtml(
         input.studentName,
       )}'s classes and you'll get an email for each one.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Receipt no.", input.invoiceNumber)}
         ${factRow("Amount paid", input.amount)}
         ${factRow("Classes", String(input.classCount))}
         ${input.validUntil ? factRow("Valid until", input.validUntil) : ""}
       </table>
       ${button("View receipt", input.receiptUrl)}`,
    ),
  };
}

export function paymentFailedEmail(input: {
  parentName: string;
  studentName: string;
  packageName: string;
  amount: string;
  reason?: string | null;
  payUrl?: string | null;
}): EmailTemplate {
  return {
    subject: `Payment didn't go through — ${input.packageName}`,
    html: layout(
      `${input.amount} for ${input.studentName} wasn't collected.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">Your payment for <strong>${escapeHtml(
         input.packageName,
       )}</strong> didn't complete, so nothing has been charged.</p>
       ${input.reason ? `<p style="font-size:14px;line-height:1.5;color:#374151;">${escapeHtml(input.reason)}</p>` : ""}
       ${input.payUrl ? button("Try again", input.payUrl) : ""}
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">If you've been charged but see this email, reply to it and we'll check — a duplicate charge is never kept.</p>`,
    ),
  };
}

export function packageLowBalanceEmail(input: {
  parentName: string;
  studentName: string;
  packageName: string;
  classesRemaining: number;
}): EmailTemplate {
  return {
    subject: `${input.classesRemaining} class${input.classesRemaining === 1 ? "" : "es"} left for ${input.studentName}`,
    html: layout(
      `${input.studentName}'s package is nearly used up.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;"><strong>${escapeHtml(
         input.studentName,
       )}</strong> has ${input.classesRemaining} class${
         input.classesRemaining === 1 ? "" : "es"
       } left on ${escapeHtml(input.packageName)}. Your counsellor will be in touch about renewing so classes continue without a gap.</p>`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Timetables (Phase 8). A daily series can be 60 classes; one email per class
// per recipient would be 180 emails for one click, so a series sends a single
// timetable instead. Join links are deliberately not listed per class: each
// class's join button unlocks on the dashboard 15 minutes before it starts.
// ---------------------------------------------------------------------------

export function classTimetableEmail(input: {
  recipientName: string;
  forTeacher: boolean;
  studentName: string;
  subjectName: string;
  teacherName: string;
  periodLabel: string;
  durationMinutes: number;
  timeZoneLabel: string;
  classes: { when: string; topic?: string | null }[];
  dashboardUrl: string;
}): EmailTemplate {
  const rows = input.classes
    .map(
      (entry, index) =>
        `<tr>
           <td style="padding:6px 10px 6px 0;font-size:12px;color:#6B7280;vertical-align:top;">${index + 1}</td>
           <td style="padding:6px 10px 6px 0;font-size:13px;color:#14161A;vertical-align:top;white-space:nowrap;">${escapeHtml(entry.when)}</td>
           <td style="padding:6px 0;font-size:13px;color:${entry.topic ? "#14161A" : "#9CA3AF"};vertical-align:top;">${escapeHtml(
             entry.topic || "Topic to be announced",
           )}</td>
         </tr>`,
    )
    .join("");

  return {
    subject: `Timetable: ${input.classes.length} ${input.subjectName} classes${
      input.forTeacher ? ` with ${input.studentName}` : ""
    }`,
    html: layout(
      `${input.classes.length} ${input.subjectName} classes over ${input.periodLabel}.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.recipientName)},</p>
       <p style="font-size:15px;line-height:1.5;">${
         input.forTeacher
           ? `Your timetable with <strong>${escapeHtml(input.studentName)}</strong> is set.`
           : `<strong>${escapeHtml(input.studentName)}</strong>'s timetable is set.`
       } Topics are added by the teacher as the classes approach — you'll see them on the dashboard.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Subject", input.subjectName)}
         ${factRow("Teacher", input.teacherName)}
         ${factRow("Period", input.periodLabel)}
         ${factRow("Each class", `${input.durationMinutes} minutes`)}
         ${factRow("Times shown in", input.timeZoneLabel)}
       </table>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px;border-top:1px solid #E5E7EB;width:100%;">
         ${rows}
       </table>
       ${button("Open the dashboard", input.dashboardUrl)}
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">Each class's join button unlocks 15 minutes before it starts, for the assigned student and teacher only.</p>`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Class reports + homework (Phase 8). Sent to parents: the student sees the
// same report on their own dashboard.
// ---------------------------------------------------------------------------

export function classReportEmail(input: {
  parentName: string;
  studentName: string;
  subjectName: string;
  teacherName: string;
  when: string;
  attendance: string;
  topicsCovered: string[];
  remarks?: string | null;
  homework: { title: string; due?: string | null }[];
  progressUrl: string;
}): EmailTemplate {
  const homework =
    input.homework.length > 0
      ? `<p style="margin-top:16px;font-size:13px;font-weight:700;color:#14161A;">Homework</p>
         <ul style="margin:6px 0 0 18px;padding:0;font-size:13px;color:#14161A;">${input.homework
           .map((item) => `<li>${escapeHtml(item.title)}${item.due ? ` — due ${escapeHtml(item.due)}` : ""}</li>`)
           .join("")}</ul>`
      : "";

  return {
    subject: `Class report: ${input.studentName} — ${input.subjectName}`,
    html: layout(
      `${input.teacherName}'s report on ${input.studentName}'s ${input.subjectName} class.`,
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">${escapeHtml(input.teacherName)} has filed the report for ${escapeHtml(
         input.studentName,
       )}'s class.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Subject", input.subjectName)}
         ${factRow("Class", input.when)}
         ${factRow("Attendance", input.attendance)}
         ${input.topicsCovered.length > 0 ? factRow("Covered", input.topicsCovered.join(", ")) : ""}
         ${input.remarks ? factRow("Teacher's note", input.remarks) : ""}
       </table>
       ${homework}
       ${button("See progress", input.progressUrl)}`,
    ),
  };
}

function staffRoleLabel(role: string): string {
  if (role === "SUPER_ADMIN") return "Super Admin";
  if (role === "COUNSELOR") return "Counsellor";
  if (role === "ADMIN") return "Admin";
  return role;
}

// One-time code sent when an admin creates a staff account from Users & Roles.
// The new staff member reads the code out to the admin, who enters it to
// confirm the email address is real and reachable — see lib/auth/staff-otp.ts.
export function staffOtpEmail(input: { name: string; code: string; role: string; ttlMinutes: number }): EmailTemplate {
  return {
    subject: `${input.code} is your Remedial One verification code`,
    html: layout(
      "Use this code to verify your email for your Remedial One staff account.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">A Remedial One <strong>${staffRoleLabel(input.role)}</strong> account is being set up for this email address. Share this code with the administrator creating your account:</p>
       <p style="margin:20px 0;font-size:32px;font-weight:700;letter-spacing:8px;color:#14161A;">${input.code}</p>
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This code expires in ${input.ttlMinutes} minutes. If you weren't expecting this, you can ignore this email — no account will be activated.</p>`,
    ),
  };
}

export function staffAccountReadyEmail(input: { name: string; role: string; setPasswordUrl: string }): EmailTemplate {
  return {
    subject: "Your Remedial One staff account is ready",
    html: layout(
      "Your email is verified. Set a password to sign in.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.name)},</p>
       <p style="font-size:15px;line-height:1.5;">Your email is verified and your <strong>${staffRoleLabel(input.role)}</strong> account is active. Set a password to sign in to the dashboard.</p>
       ${button("Set your password", input.setPasswordUrl)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">This link expires in 24 hours. If it lapses, use "Forgot password" on the login page.</p>`,
    ),
  };
}

// ---------------------------------------------------------------------------
// Demo classes for leads (2026-12-01). The family has no account yet, so the
// email carries the pasted meeting link itself.
// ---------------------------------------------------------------------------

type DemoEmailFacts = {
  studentName: string;
  subjectName: string;
  teacherName: string;
  /** Already formatted in the recipient's zone, zone named. */
  when: string;
  durationMinutes: number;
  gradeLabel?: string | null;
  meetingUrl?: string | null;
  instructions?: string | null;
};

function demoFactRows(f: DemoEmailFacts): string {
  return `${factRow("Student", f.studentName)}
       ${factRow("Subject", f.subjectName)}
       ${f.gradeLabel ? factRow("Class", f.gradeLabel) : ""}
       ${factRow("Teacher", f.teacherName)}
       ${factRow("When", f.when)}
       ${factRow("Duration", `${f.durationMinutes} minutes`)}
       ${factRow("Class link", f.meetingUrl || "We'll send the link before the class")}`;
}

function safeUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

export function demoScheduledEmail(input: DemoEmailFacts & { forTeacher?: boolean; previousWhen?: string | null }): EmailTemplate {
  const moved = Boolean(input.previousWhen);
  const link = safeUrl(input.meetingUrl);
  return {
    subject: `${moved ? "Demo class moved" : "Demo class booked"}: ${input.subjectName} — ${input.when}`,
    html: layout(
      `${input.subjectName} demo ${moved ? "moved to" : "on"} ${input.when}.`,
      `<p style="font-size:15px;line-height:1.5;">${
        input.forTeacher
          ? `You have a demo class with <strong>${escapeHtml(input.studentName)}</strong>, a prospective student.`
          : `Your demo class with Remedial One is ${moved ? "rescheduled" : "booked"}.`
      }${moved ? ` The earlier time (${escapeHtml(input.previousWhen!)}) no longer applies.` : ""}</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${demoFactRows(input)}
       </table>
       ${input.instructions ? `<p style="margin-top:16px;font-size:14px;line-height:1.5;"><strong>Instructions:</strong> ${escapeHtml(input.instructions)}</p>` : ""}
       ${link ? button("Join the demo", link) : ""}
       <p style="margin-top:20px;font-size:12px;color:#6B7280;">${
         input.forTeacher
           ? "Please join a few minutes early and add your feedback on your dashboard afterwards."
           : "Please join from a laptop or tablet with a working microphone, a few minutes early. Reply to this email if you need to change the time."
       }</p>`,
    ),
  };
}

export function demoCancelledEmail(input: Omit<DemoEmailFacts, "durationMinutes" | "meetingUrl"> & { reason?: string | null }): EmailTemplate {
  return {
    subject: `Demo class cancelled: ${input.subjectName} — ${input.when}`,
    html: layout(
      `The ${input.subjectName} demo on ${input.when} is cancelled.`,
      `<p style="font-size:15px;line-height:1.5;">The demo class below has been cancelled.${
        input.reason ? ` Reason: ${escapeHtml(input.reason)}.` : ""
      } Our counsellor will be in touch to find a new time.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;">
         ${factRow("Student", input.studentName)}
         ${factRow("Subject", input.subjectName)}
         ${factRow("Teacher", input.teacherName)}
         ${factRow("Was", input.when)}
       </table>`,
    ),
  };
}

/**
 * Generic "something new came in" email for owner alerts
 * (lib/notifications/ownerAlerts.ts) — sign-ups, teacher applications,
 * payments, student queries, test sends. Empty fact values are dropped.
 */
export function ownerAlertEmail(input: {
  title: string;
  intro: string;
  facts?: [label: string, value: string | null | undefined][];
  actionLabel?: string;
  actionUrl?: string;
}): EmailTemplate {
  const facts = (input.facts ?? []).filter(([, v]) => v && v.trim());
  return {
    subject: `${input.title} — Remedial One`,
    html: layout(
      escapeHtml(input.title),
      `<p style="font-size:16px;font-weight:700;margin:0 0 8px;">${escapeHtml(input.title)}</p>
       <p style="font-size:15px;line-height:1.5;margin:0;">${escapeHtml(input.intro)}</p>
       ${
         facts.length
           ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">${facts
               .map(([label, value]) => factRow(escapeHtml(label), value!))
               .join("")}</table>`
           : ""
       }
       ${input.actionUrl ? button(input.actionLabel ?? "Open admin panel", input.actionUrl) : ""}
       <p style="font-size:12px;color:#9CA3AF;margin-top:24px;">You get this because your address is on the alert list in Admin → Settings.</p>`,
    ),
  };
}

// Parent review request (2026-12-08). Asks for honest feedback on the
// family's own review page; the Google review link is offered there to every
// parent, whatever they rate.
export function parentReviewRequestEmail(input: {
  parentName: string;
  studentName: string;
  stage: "AFTER_DEMO" | "FIRST_MONTH" | "MANUAL";
  url: string;
}): EmailTemplate {
  const what =
    input.stage === "AFTER_DEMO"
      ? `the demo class with ${escapeHtml(input.studentName)}`
      : input.stage === "FIRST_MONTH"
        ? `${escapeHtml(input.studentName)}'s first month of classes`
        : `${escapeHtml(input.studentName)}'s classes`;
  return {
    subject: input.stage === "AFTER_DEMO" ? "How was the demo class? — Remedial One" : "How are the classes going? — Remedial One",
    html: layout(
      "Two minutes of honest feedback helps us, and helps other parents.",
      `<p style="font-size:15px;line-height:1.5;">Hi ${escapeHtml(input.parentName)},</p>
       <p style="font-size:15px;line-height:1.5;">How was ${what}? We read every response, good or bad, and it goes straight to the academic team.</p>
       <p style="font-size:15px;line-height:1.5;">It takes about two minutes: a rating out of 5 and a few words.</p>
       ${button("Share your feedback", input.url)}
       <p style="margin-top:24px;font-size:12px;color:#6B7280;">Nothing you write is shown on our website unless you tick the box allowing it. This link is personal to your family.</p>`,
    ),
  };
}
