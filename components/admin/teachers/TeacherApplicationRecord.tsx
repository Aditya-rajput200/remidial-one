"use client";

import { Download, Eye, FileText, ShieldAlert, ShieldCheck } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, Facts } from "@/components/admin/leads/LeadUi";
import { DEMO_RATING_CATEGORIES, REQUIRED_DOC_TYPES, TECH_ASSESSMENT_ITEMS } from "@/lib/teacher/constants";

/**
 * Everything a teacher submitted in their application + the full onboarding
 * record (documents, counselling, demo scores, tech check, verification
 * history), read-only, for the Teachers section. Data comes from the
 * onboarding API (GET /api/teacher-onboarding/[id], `teacher_onboarding.read`);
 * documents open through the proxied, audited download route — the stored
 * file URL is never exposed.
 */

type Doc = {
  id: string;
  type: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string;
  createdAt: string;
  verifiedAt: string | null;
  verifiedByName: string | null;
  uploadedByName: string;
  downloadUrl: string;
};

type Application = {
  id: string;
  status: string;
  user: { name: string; email: string; createdAt: string };
  teacherCode: string | null;
  createdAt: string;
  onboardingFormSubmittedAt: string | null;
  onboardedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  profileCompletion: { percent: number; missing: string[] };
  personal: {
    phone: string | null;
    whatsapp: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    addressLine: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  };
  professional: {
    highestQualification: string | null;
    degree: string | null;
    institution: string | null;
    qualificationYear: number | null;
    yearsExperience: number | null;
    currentOccupation: string | null;
    previousExperience: string | null;
    employmentType: string | null;
    availabilityHoursPerWeek: number | null;
    bio: string | null;
    teachingStyle: string | null;
    qualifications: string | null;
    languages: string[];
    boards: string[];
    subjects: { name: string }[];
    grades: { name: string }[];
  };
  preferences: {
    preferredMode: string | null;
    preferredStudentAgeGroup: string | null;
    preferredClassDurationMin: number | null;
    preferredDays: string[];
    preferredHours: string | null;
    expectedRate: number | null;
    expectedMonthlyEarnings: number | null;
  };
  documents: Doc[];
  counselingSessions: {
    id: string;
    scheduledAt: string | null;
    mode: string | null;
    counselorName: string | null;
    notes: string | null;
    teacherExpectations: string | null;
    subjectDiscussion: string | null;
    experienceVerified: boolean | null;
    communicationNotes: string | null;
    availabilityNotes: string | null;
    compensationNotes: string | null;
    recommendation: string | null;
    outcome: string | null;
  }[];
  demos: {
    id: string;
    scheduledAt: string;
    subject: string | null;
    gradeLabel: string | null;
    topic: string | null;
    durationMinutes: number | null;
    evaluatorName: string | null;
    result: string | null;
    ratings: Record<string, number> | null;
    evaluatorComments: string | null;
    evaluatedAt: string | null;
  }[];
  techAssessment: {
    items: Record<string, string> | null;
    adminNotes: string | null;
    assessedByName: string | null;
    completedAt: string | null;
  } | null;
  verificationEvents: { id: string; action: string; reason: string | null; actorName: string; createdAt: string }[];
  lead: { leadCode: string; source: string | null; createdAt: string } | null;
};

const DOC_LABELS: Record<string, string> = {
  AADHAAR: "Aadhaar card",
  PAN: "PAN card",
  PHOTO: "Profile photo",
  QUALIFICATION_CERTIFICATE: "Qualification certificate",
  EXPERIENCE_CERTIFICATE: "Experience certificate",
  RESUME: "Resume",
  OTHER: "Other document",
};

const TECH_LABEL: Record<string, { text: string; tone: "lime" | "ink" | "outline" }> = {
  AVAILABLE: { text: "Available", tone: "lime" },
  NOT_AVAILABLE: { text: "Not available", tone: "ink" },
  NEEDS_VERIFICATION: { text: "Needs check", tone: "outline" },
};

function date(v: string | null | undefined, withTime = false) {
  if (!v) return "—";
  return new Date(v).toLocaleString("en-IN", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}
function list(v: string[] | null | undefined) {
  return v && v.length ? v.join(", ") : "—";
}
function words(v: string | null | undefined) {
  return v ? v.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "—";
}
function size(bytes: number | null) {
  if (!bytes) return "";
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
function money(v: number | null) {
  return v == null ? "—" : `₹${v.toLocaleString("en-IN")}`;
}
function LongText({ value }: { value: string | null | undefined }) {
  return value ? <span className="whitespace-pre-line">{value}</span> : <>—</>;
}

export function TeacherApplicationRecord({ mentorProfileId }: { mentorProfileId: string }) {
  const { data, error } = useApi<{ applicant?: Application; error?: string }>(`/api/teacher-onboarding/${mentorProfileId}`);

  if (error && !data) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Application details aren't available"
        description={`${error}. Viewing a teacher's application and documents needs the “teacher onboarding – view” permission; ask a super admin if you need access.`}
      />
    );
  }
  if (!data) return <SkeletonTable rows={6} cols={2} />;
  const a = data.applicant;
  if (!a) {
    return <EmptyState icon={FileText} title="No application on file" description={data.error ?? "This teacher has no onboarding record."} />;
  }

  const p = a.personal;
  const pro = a.professional;
  const pref = a.preferences;
  const uploadedTypes = new Set(a.documents.map((d) => d.type));
  const missingRequired = REQUIRED_DOC_TYPES.filter((t) => !uploadedTypes.has(t));

  return (
    <div className="flex flex-col gap-5">
      <DetailSection title="Application">
        <Facts
          items={[
            { label: "Status", value: <Badge tone={a.status === "ACTIVE" ? "lime" : "outline"}>{words(a.status)}</Badge> },
            { label: "Teacher Master ID", value: a.teacherCode ?? "—" },
            { label: "Lead", value: a.lead ? `${a.lead.leadCode}${a.lead.source ? ` · ${words(a.lead.source)}` : ""}` : "—" },
            { label: "Application submitted", value: date(a.onboardingFormSubmittedAt, true) },
            { label: "Reviewed", value: date(a.reviewedAt, true) },
            { label: "Onboarded", value: date(a.onboardedAt, true) },
            { label: "Profile completion", value: `${a.profileCompletion.percent}%${a.profileCompletion.missing.length ? ` · missing: ${a.profileCompletion.missing.join(", ")}` : ""}` },
            ...(a.rejectionReason ? [{ label: "Rejection reason", value: a.rejectionReason }] : []),
          ]}
        />
      </DetailSection>

      <DetailSection
        title={`Documents (${a.documents.length})`}
        action={
          missingRequired.length ? (
            <span className="text-xs font-medium text-amber-700">Missing: {missingRequired.map((t) => DOC_LABELS[t] ?? t).join(", ")}</span>
          ) : null
        }
      >
        {a.documents.length === 0 ? (
          <p className="text-sm text-muted">No documents uploaded.</p>
        ) : (
          <ul className="divide-y divide-border">
            {a.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink">{DOC_LABELS[d.type] ?? words(d.type)}</span>
                      {d.verifiedAt ? (
                        <Badge tone="lime" className="gap-1">
                          <ShieldCheck className="h-3 w-3" aria-hidden /> Verified{d.verifiedByName ? ` by ${d.verifiedByName}` : ""}
                        </Badge>
                      ) : (
                        <Badge tone="outline">Not verified</Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {d.fileName}
                      {d.fileSize ? ` · ${size(d.fileSize)}` : ""} · uploaded {date(d.createdAt)} by {d.uploadedByName}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={d.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:border-ink/40"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden /> View
                  </a>
                  <a
                    href={d.downloadUrl}
                    download={d.fileName}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:border-ink/40"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden /> Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-2">Every view or download is recorded in the audit log.</p>
      </DetailSection>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <DetailSection title="Personal details">
          <Facts
            items={[
              { label: "Full name", value: a.user.name },
              { label: "Email", value: a.user.email },
              { label: "Phone", value: p.phone ?? "—" },
              { label: "WhatsApp", value: p.whatsapp ?? "—" },
              { label: "Date of birth", value: date(p.dateOfBirth) },
              { label: "Gender", value: words(p.gender) },
              { label: "Address", value: p.addressLine ?? "—" },
              { label: "City", value: p.city ?? "—" },
              { label: "State", value: p.state ?? "—" },
              { label: "PIN code", value: p.pincode ?? "—" },
            ]}
          />
        </DetailSection>

        <DetailSection title="Teaching preferences">
          <Facts
            items={[
              { label: "Employment", value: words(pro.employmentType) },
              { label: "Hours per week", value: pro.availabilityHoursPerWeek ?? "—" },
              { label: "Preferred mode", value: words(pref.preferredMode) },
              { label: "Student age group", value: pref.preferredStudentAgeGroup ?? "—" },
              { label: "Class duration", value: pref.preferredClassDurationMin ? `${pref.preferredClassDurationMin} min` : "—" },
              { label: "Preferred days", value: list(pref.preferredDays) },
              { label: "Preferred hours", value: pref.preferredHours ?? "—" },
              { label: "Expected rate (per hour)", value: money(pref.expectedRate) },
              { label: "Expected monthly earnings", value: money(pref.expectedMonthlyEarnings) },
            ]}
          />
        </DetailSection>
      </div>

      <DetailSection title="Academic & experience">
        <Facts
          items={[
            { label: "Highest qualification", value: pro.highestQualification ?? "—" },
            { label: "Degree", value: pro.degree ?? "—" },
            { label: "Institution", value: pro.institution ?? "—" },
            { label: "Year of qualification", value: pro.qualificationYear ?? "—" },
            { label: "Teaching experience", value: pro.yearsExperience != null ? `${pro.yearsExperience} years` : "—" },
            { label: "Current occupation", value: pro.currentOccupation ?? "—" },
            { label: "Subjects", value: list(pro.subjects.map((s) => s.name)) },
            { label: "Classes", value: list(pro.grades.map((g) => g.name)) },
            { label: "Boards", value: list(pro.boards) },
            { label: "Languages", value: list(pro.languages) },
            { label: "About / bio", value: <LongText value={pro.bio} /> },
            { label: "Previous experience", value: <LongText value={pro.previousExperience} /> },
            { label: "Teaching style", value: <LongText value={pro.teachingStyle} /> },
            { label: "Other qualifications", value: <LongText value={pro.qualifications} /> },
          ]}
        />
      </DetailSection>

      <DetailSection title={`Demo classes (${a.demos.length})`}>
        {a.demos.length === 0 ? (
          <p className="text-sm text-muted">No demo classes recorded.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {a.demos.map((d) => {
              const scores = d.ratings ? Object.values(d.ratings).filter((n) => typeof n === "number") : [];
              const avg = scores.length ? (scores.reduce((x, y) => x + y, 0) / scores.length).toFixed(1) : null;
              return (
                <div key={d.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium text-ink">
                      {date(d.scheduledAt, true)} · {[d.subject, d.gradeLabel, d.topic].filter(Boolean).join(" · ") || "Demo"}
                    </div>
                    <div className="flex items-center gap-2">
                      {avg ? <span className="text-xs text-muted">Average {avg} / 5</span> : null}
                      <Badge tone={d.result === "PASS" ? "lime" : d.result === "FAIL" ? "ink" : "outline"}>{d.result ? words(d.result) : "Not scored"}</Badge>
                    </div>
                  </div>
                  {d.ratings ? (
                    <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
                      {DEMO_RATING_CATEGORIES.filter((c) => d.ratings?.[c.key] != null).map((c) => (
                        <div key={c.key} className="flex justify-between gap-2 text-xs">
                          <dt className="text-muted">{c.label}</dt>
                          <dd className="font-semibold text-ink">{d.ratings?.[c.key]}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {d.evaluatorComments ? <p className="mt-3 whitespace-pre-line text-sm text-muted">{d.evaluatorComments}</p> : null}
                  {d.evaluatorName ? <p className="mt-2 text-xs text-muted-2">Evaluated by {d.evaluatorName}{d.evaluatedAt ? ` on ${date(d.evaluatedAt)}` : ""}</p> : null}
                </div>
              );
            })}
          </div>
        )}
      </DetailSection>

      <DetailSection title={`Counselling (${a.counselingSessions.length})`}>
        {a.counselingSessions.length === 0 ? (
          <p className="text-sm text-muted">No counselling sessions recorded.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {a.counselingSessions.map((c) => (
              <div key={c.id} className="rounded-xl border border-border p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-ink">
                    {date(c.scheduledAt, true)}
                    {c.mode ? ` · ${words(c.mode)}` : ""}
                    {c.counselorName ? ` · ${c.counselorName}` : ""}
                  </span>
                  {c.outcome ? <Badge tone="outline">{words(c.outcome)}</Badge> : null}
                </div>
                <Facts
                  items={[
                    { label: "Recommendation", value: <LongText value={c.recommendation} /> },
                    { label: "Experience verified", value: c.experienceVerified == null ? "—" : c.experienceVerified ? "Yes" : "No" },
                    { label: "Teacher expectations", value: <LongText value={c.teacherExpectations} /> },
                    { label: "Subject discussion", value: <LongText value={c.subjectDiscussion} /> },
                    { label: "Communication", value: <LongText value={c.communicationNotes} /> },
                    { label: "Availability", value: <LongText value={c.availabilityNotes} /> },
                    { label: "Compensation", value: <LongText value={c.compensationNotes} /> },
                    { label: "Notes", value: <LongText value={c.notes} /> },
                  ]}
                />
              </div>
            ))}
          </div>
        )}
      </DetailSection>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <DetailSection title="Technical setup check">
          {a.techAssessment?.items ? (
            <>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {TECH_ASSESSMENT_ITEMS.map((item) => {
                  const state = a.techAssessment?.items?.[item.key];
                  const label = state ? TECH_LABEL[state] : null;
                  return (
                    <li key={item.key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted">{item.label}</span>
                      {label ? <Badge tone={label.tone}>{label.text}</Badge> : <span className="text-muted-2">—</span>}
                    </li>
                  );
                })}
              </ul>
              {a.techAssessment.adminNotes ? <p className="mt-3 whitespace-pre-line text-sm text-muted">{a.techAssessment.adminNotes}</p> : null}
              {a.techAssessment.assessedByName ? (
                <p className="mt-2 text-xs text-muted-2">
                  Checked by {a.techAssessment.assessedByName}
                  {a.techAssessment.completedAt ? ` on ${date(a.techAssessment.completedAt)}` : ""}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted">No technical check recorded.</p>
          )}
        </DetailSection>

        <DetailSection title="Verification history">
          {a.verificationEvents.length === 0 ? (
            <p className="text-sm text-muted">No verification actions yet.</p>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {a.verificationEvents.map((e) => (
                <li key={e.id} className="text-sm">
                  <span className="font-medium text-ink">{words(e.action)}</span>
                  <span className="text-muted"> · {e.actorName} · {date(e.createdAt, true)}</span>
                  {e.reason ? <div className="whitespace-pre-line text-xs text-muted">{e.reason}</div> : null}
                </li>
              ))}
            </ol>
          )}
        </DetailSection>
      </div>
    </div>
  );
}
