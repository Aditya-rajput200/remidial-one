"use client";

import { use, useState } from "react";
import Link from "next/link";
import { Ban, RotateCcw, Star, GraduationCap, ExternalLink } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { AdminBreadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonDetailHeader, SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, Facts, Segmented, formatDate } from "@/components/admin/leads/LeadUi";
import { AvailabilityEditor } from "@/components/admin/teachers/AvailabilityEditor";
import { TeacherApplicationRecord } from "@/components/admin/teachers/TeacherApplicationRecord";
import { classLabel } from "@/lib/matching/classes";
import { formatSlot } from "@/lib/matching/slots";
import { toast } from "@/lib/toast";
import { DeleteAccountPanel } from "@/components/admin/DeleteAccountPanel";
import { PublicProfileEditor } from "@/components/admin/teachers/PublicProfileEditor";

type Overview = {
  mentor: {
    id: string;
    status: string;
    isPublicProfile: boolean;
    bio: string | null;
    profileVideoUrl: string | null;
    phone: string | null;
    whatsapp: string | null;
    city: string | null;
    state: string | null;
    highestQualification: string | null;
    degree: string | null;
    institution: string | null;
    yearsExperience: number | null;
    qualifications: string | null;
    teachingStyle: string | null;
    languages: string[];
    boards: string[];
    employmentType: string | null;
    preferredMode: string | null;
    preferredDays: string[];
    preferredHours: string | null;
    availabilityHoursPerWeek: number | null;
    maxStudents: number | null;
    maxClassesPerDay: number | null;
    timezone: string | null;
    onboardedAt: string | null;
    teacherCode: string | null;
    expectedMonthlyEarnings: number | null;
    lead: { id: string; leadCode: string; createdAt: string; source: string | null } | null;
    createdAt: string;
    user: { id: string; name: string; email: string; status: string; timezone: string; avatarUrl: string | null };
    subjects: { id: string; name: string }[];
    grades: { id: string; name: string; range: string }[];
    availability: { id: string; dayOfWeek: number; startHour: number; endHour: number }[];
    unavailability: { id: string; startsAt: string; endsAt: string; reason: string | null }[];
    requirements: {
      id: string;
      status: string;
      gradeLabel: string | null;
      assignedAt: string | null;
      preferredSlots: string[];
      subject: { name: string };
      student: { id: string; grade: string | null; user: { name: string }; packages: { name: string; status: string }[] };
      bookings: { scheduledAt: string }[];
      _count: { bookings: number };
    }[];
  };
  performance: {
    upcoming: number;
    completed: number;
    cancelled: number;
    missed: number;
    averageRating: number | null;
    reviewCount: number;
    activeStudents: number;
    totalConducted: number;
    completionRate: number | null;
    attendance: Record<string, number>;
    demos: Record<string, number>;
    averages: { teachingQuality: number | null; clarity: number | null; punctuality: number | null; overall: number | null };
  };
  reviews: {
    id: string;
    teachingQuality: number;
    clarity: number;
    punctuality: number;
    overall: number;
    review: string | null;
    createdAt: string;
    student: { user: { name: string } };
    booking: { scheduledAt: string; subject: { name: string } };
  }[];
  can: { editAvailability: boolean; suspend: boolean; managePublicProfile: boolean };
};

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "publicProfile", label: "Public profile" },
  { key: "application", label: "Application & documents" },
  { key: "availability", label: "Availability" },
  { key: "students", label: "Assigned students" },
  { key: "performance", label: "Class performance" },
  { key: "reviews", label: "Feedback & reviews" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-ink">{value}</div>
      {hint ? <div className="text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

function Stars({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-muted-2">—</span>;
  const rounded = Math.round(value * 10) / 10;
  return (
    <span className="inline-flex items-center gap-1">
      <Star className="h-4 w-4 fill-current text-amber-500" aria-hidden />
      {rounded}
    </span>
  );
}

export default function AdminTeacherDetailPage(props: PageProps<"/admin/mentors/[id]">) {
  const { id } = use(props.params);
  // ?tab=application deep-links straight to the application & documents (Teachers table button).
  const search = use(props.searchParams);
  const requestedTab = Array.isArray(search.tab) ? search.tab[0] : search.tab;
  const { data, error, refresh } = useApi<Overview>(`/api/admin/mentors/${id}/overview`);
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.key === requestedTab) ? (requestedTab as Tab) : "overview"));
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (error && !data) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Teacher not available"
        description={error}
        action={<Button href="/admin/mentors" variant="primary-black">Back to teachers</Button>}
      />
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonDetailHeader />
        <SkeletonTable rows={5} cols={3} />
      </div>
    );
  }

  const { mentor, performance, reviews, can } = data;

  async function patch(body: object, success: string) {
    setBusy(true);
    const res = await fetch(`/api/admin/mentors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      toast.error(b?.error ?? "Could not update this teacher.");
      return false;
    }
    toast.success(success);
    await refresh();
    return true;
  }

  return (
    <div className="flex flex-col gap-5">
      <AdminBreadcrumbs
        items={[
          { name: "Teachers", path: "/admin/mentors" },
          { name: mentor.user.name, path: `/admin/mentors/${mentor.id}` },
        ]}
      />

      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{mentor.user.name}</h1>
          <p className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-ink px-2.5 py-1 text-white" title="Teacher Master ID">
              {mentor.teacherCode ?? "Master ID on approval"}
            </span>
            {mentor.lead ? (
              <span className="rounded-full bg-surface px-2.5 py-1 text-muted" title="Original Teacher Lead ID">
                Lead {mentor.lead.leadCode}
              </span>
            ) : null}
          </p>
          <p className="text-sm text-muted">
            {mentor.user.email}
            {mentor.phone ? ` · ${mentor.phone}` : ""}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={mentor.status === "ACTIVE" ? "lime" : "outline"}>{mentor.status}</Badge>
            {mentor.subjects.map((s) => (
              <Badge key={s.id} tone="outline">{s.name}</Badge>
            ))}
          </div>
        </div>
        {mentor.status === "ACTIVE" && mentor.isPublicProfile ? (
          <Button href={`/mentors/${mentor.id}`} size="sm" variant="secondary-outline">
            <ExternalLink className="h-4 w-4" aria-hidden /> View public profile
          </Button>
        ) : mentor.status === "ACTIVE" ? <Badge tone="outline">Hidden from public</Badge> : null}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Students" value={performance.activeStudents} hint={mentor.maxStudents ? `of ${mentor.maxStudents} max` : undefined} />
          <Stat label="Upcoming" value={performance.upcoming} />
          <Stat label="Completed" value={performance.completed} />
          <Stat label="Rating" value={<Stars value={performance.averageRating} />} hint={`${performance.reviewCount} reviews`} />
        </div>
      </header>

      <Segmented value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t }))} />

      {tab === "application" ? <TeacherApplicationRecord mentorProfileId={mentor.id} /> : null}

      {tab === "publicProfile" ? (
        can.managePublicProfile ? (
          <DetailSection title="Public mentor profile">
            <PublicProfileEditor
              key={`${mentor.id}-${mentor.isPublicProfile}-${mentor.bio ?? ""}-${mentor.qualifications ?? ""}-${mentor.teachingStyle ?? ""}-${mentor.profileVideoUrl ?? ""}-${mentor.user.avatarUrl ?? ""}`}
              mentorId={mentor.id}
              initial={{ bio: mentor.bio, qualifications: mentor.qualifications, teachingStyle: mentor.teachingStyle, profileVideoUrl: mentor.profileVideoUrl, profileImageUrl: mentor.user.avatarUrl, isPublicProfile: mentor.isPublicProfile }}
              busy={busy}
              onSave={(values) => patch({ action: "publicProfile", bio: values.bio ?? "", qualifications: values.qualifications ?? "", teachingStyle: values.teachingStyle ?? "", profileVideoUrl: values.profileVideoUrl ?? "", profileImageUrl: values.profileImageUrl ?? "", isPublicProfile: values.isPublicProfile }, "Public mentor profile saved")}
            />
          </DetailSection>
        ) : <EmptyState icon={GraduationCap} title="Profile editing unavailable" description="You don’t have permission to manage public mentor profiles." />
      ) : null}

      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <DetailSection title="Profile">
            <Facts
              items={[
                { label: "Qualification", value: [mentor.highestQualification, mentor.degree].filter(Boolean).join(" · ") || "—" },
                { label: "Institution", value: mentor.institution ?? "—" },
                { label: "Experience", value: mentor.yearsExperience != null ? `${mentor.yearsExperience} years` : "—" },
                { label: "Employment", value: mentor.employmentType?.replace("_", " ").toLowerCase() ?? "—" },
                { label: "Subjects", value: mentor.subjects.map((s) => s.name).join(", ") || "—" },
                { label: "Eligible classes", value: mentor.grades.map((g) => g.name).join(", ") || "—" },
                { label: "Boards", value: mentor.boards.join(", ") || "—" },
                { label: "Languages", value: mentor.languages.join(", ") || "—" },
                { label: "Location", value: [mentor.city, mentor.state].filter(Boolean).join(", ") || "—" },
                { label: "Onboarded", value: formatDate(mentor.onboardedAt) },
                { label: "Teacher Master ID", value: mentor.teacherCode ?? "—" },
                { label: "Original Teacher Lead ID", value: mentor.lead ? `${mentor.lead.leadCode} (lead since ${formatDate(mentor.lead.createdAt)})` : "Joined without a lead" },
                { label: "Expected monthly earnings", value: mentor.expectedMonthlyEarnings != null ? `₹${mentor.expectedMonthlyEarnings.toLocaleString("en-IN")}` : "—" },
              ]}
            />
            {mentor.bio ? <p className="mt-4 whitespace-pre-wrap text-sm text-muted">{mentor.bio}</p> : null}
          </DetailSection>
          <DetailSection title="Teaching preferences">
            <Facts
              items={[
                { label: "Mode", value: mentor.preferredMode ?? "—" },
                { label: "Preferred days", value: mentor.preferredDays.join(", ") || "—" },
                { label: "Preferred hours", value: mentor.preferredHours ?? "—" },
                { label: "Hours / week", value: mentor.availabilityHoursPerWeek ?? "—" },
                { label: "Max students", value: mentor.maxStudents ?? "No limit" },
                { label: "Max classes / day", value: mentor.maxClassesPerDay ?? "No limit" },
                { label: "Time zone", value: mentor.timezone ?? mentor.user.timezone },
                { label: "Teaching style", value: mentor.teachingStyle ?? "—" },
              ]}
            />
          </DetailSection>
          {can.suspend ? (
            <DetailSection title="Account">
              {mentor.status === "SUSPENDED" ? (
                <Button size="sm" variant="primary-lime" disabled={busy} onClick={() => patch({ action: "reactivate" }, "Teacher reactivated")}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Reactivate
                </Button>
              ) : suspending ? (
                <div className="flex flex-col gap-2">
                  <Textarea placeholder="Reason (required, kept in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="primary-black"
                      disabled={busy || !reason.trim()}
                      onClick={async () => {
                        if (await patch({ action: "suspend", reason }, "Teacher suspended")) {
                          setSuspending(false);
                          setReason("");
                        }
                      }}
                    >
                      Confirm suspension
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSuspending(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" className="text-error hover:bg-error-soft" onClick={() => setSuspending(true)}>
                    <Ban className="h-4 w-4" aria-hidden /> Suspend
                  </Button>
                  <DeleteAccountPanel userId={mentor.user.id} label="teacher" redirectTo="/admin/mentors" listKey="/api/admin/mentors" />
                </div>
              )}
              <p className="mt-2 text-xs text-muted">
                Suspending stops new assignments and demos. Existing students keep their history; reassign them from each student&apos;s record.
              </p>
            </DetailSection>
          ) : null}
        </div>
      ) : null}

      {tab === "availability" ? (
        <DetailSection title="Availability & capacity">
          <AvailabilityEditor
            key={mentor.availability.map((a) => a.id).join(",")}
            endpoint={`/api/admin/mentors/${mentor.id}`}
            initial={mentor.availability}
            caps={{
              timezone: mentor.timezone,
              maxStudents: mentor.maxStudents,
              maxClassesPerDay: mentor.maxClassesPerDay,
              maxHoursPerWeek: mentor.availabilityHoursPerWeek,
            }}
            leave={mentor.unavailability}
            editable={can.editAvailability}
            onSaved={() => void refresh()}
          />
        </DetailSection>
      ) : null}

      {tab === "students" ? (
        <DetailSection title={`Assigned students (${mentor.requirements.length})`}>
          {mentor.requirements.length === 0 ? (
            <p className="text-sm text-muted-2">No students assigned yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                    <th className="px-3 py-2 font-medium">Student</th>
                    <th className="px-3 py-2 font-medium">Class</th>
                    <th className="px-3 py-2 font-medium">Subject</th>
                    <th className="px-3 py-2 font-medium">Package</th>
                    <th className="px-3 py-2 font-medium">Next class</th>
                    <th className="px-3 py-2 font-medium">Completed</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {mentor.requirements.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-2">
                        <Link href={`/admin/students/${r.student.id}`} className="font-medium text-ink hover:underline">
                          {r.student.user.name}
                        </Link>
                        {r.preferredSlots.length ? (
                          <div className="text-xs text-muted">{r.preferredSlots.map(formatSlot).join(" · ")}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">{classLabel(r.gradeLabel ?? r.student.grade)}</td>
                      <td className="px-3 py-2 text-xs text-ink">{r.subject.name}</td>
                      <td className="px-3 py-2 text-xs text-muted">
                        {r.student.packages[0] ? `${r.student.packages[0].name} (${r.student.packages[0].status.replace(/_/g, " ").toLowerCase()})` : "—"}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">{r.bookings[0] ? formatDate(r.bookings[0].scheduledAt, true) : "—"}</td>
                      <td className="px-3 py-2 text-xs text-ink">{r._count.bookings}</td>
                      <td className="px-3 py-2 text-xs">{r.status === "ACTIVE" ? "Active" : "Paused"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailSection>
      ) : null}

      {tab === "performance" ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Classes conducted" value={performance.totalConducted} />
            <Stat label="Completed" value={performance.completed} />
            <Stat label="Cancelled" value={performance.cancelled} />
            <Stat label="Missed (no-show)" value={performance.missed} />
            <Stat
              label="Completion rate"
              value={performance.completionRate != null ? `${performance.completionRate}%` : "—"}
              hint="Completed ÷ (completed + missed + cancelled)"
            />
            <Stat
              label="Student attendance"
              value={(() => {
                const a = performance.attendance;
                const total = (a.PRESENT ?? 0) + (a.LATE ?? 0) + (a.ABSENT ?? 0);
                return total ? `${Math.round((((a.PRESENT ?? 0) + (a.LATE ?? 0)) / total) * 100)}%` : "—";
              })()}
              hint="From teachers' class reports"
            />
            <Stat label="Average feedback" value={<Stars value={performance.averageRating} />} hint={`${performance.reviewCount} reviews`} />
            <Stat
              label="Demos"
              value={(performance.demos.COMPLETED ?? 0) + (performance.demos.SCHEDULED ?? 0)}
              hint={`${performance.demos.COMPLETED ?? 0} held · ${performance.demos.SCHEDULED ?? 0} upcoming`}
            />
          </div>
        </div>
      ) : null}

      {tab === "reviews" ? (
        <DetailSection title="Feedback & reviews">
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Teaching quality" value={<Stars value={performance.averages.teachingQuality} />} />
            <Stat label="Explanation clarity" value={<Stars value={performance.averages.clarity} />} />
            <Stat label="Punctuality" value={<Stars value={performance.averages.punctuality} />} />
            <Stat label="Overall" value={<Stars value={performance.averages.overall} />} />
          </div>
          {reviews.length === 0 ? (
            <p className="text-sm text-muted-2">No student feedback yet. Students can rate a class after attending it.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {reviews.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">
                      {r.student.user.name} · {r.booking.subject.name}
                    </span>
                    <span className="text-xs text-muted-2">{formatDate(r.booking.scheduledAt)}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    Overall {r.overall}/5 · Teaching {r.teachingQuality}/5 · Clarity {r.clarity}/5 · Punctuality {r.punctuality}/5
                  </div>
                  {r.review ? <p className="mt-1 text-sm text-ink">{r.review}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
      ) : null}
    </div>
  );
}
