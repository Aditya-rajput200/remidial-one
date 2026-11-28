"use client";

import { use, useState } from "react";
import { notFound } from "next/navigation";
import { UserRound, Ban, RotateCcw } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonDetailHeader, SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { StudentEnrollmentPanel, type StudentEnrollment } from "@/components/admin/StudentEnrollmentPanel";
import { ScheduleClassForm } from "@/components/admin/ScheduleClassForm";
import { ProgressReportView } from "@/components/dashboard/ProgressReportView";

type StudentDetail = StudentEnrollment & {
  grade: string | null;
  board: string | null;
  school: string | null;
  city: string | null;
  phone: string | null;
  whatsapp: string | null;
  learningGoals: string | null;
  preferredTime: string | null;
  onboardedAt: string | null;
  user: { id: string; name: string; email: string; status: string; createdAt: string };
  onboardedBy: { id: string; name: string } | null;
  bookings: {
    id: string;
    scheduledAt: string;
    status: string;
    subject: { name: string };
    mentor: { user: { name: string } };
  }[];
};

export default function AdminStudentDetailPage(props: PageProps<"/admin/students/[id]">) {
  const { id } = use(props.params);
  // The counsellor endpoint carries the whole enrollment picture (requirements,
  // teachers, parents) that this page now manages, not just the account.
  const key = `/api/counsellor/students/${id}`;
  const { data, error: loadError } = useApi<{ student: StudentDetail }>(key);

  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Set by a subject's "Schedule classes" button; remounts the scheduler on
  // that subject (the counter makes a second click on the same one re-open it).
  const [scheduleTarget, setScheduleTarget] = useState<{ requirementId: string; nonce: number } | null>(null);

  if (loadError) notFound();

  const student = data?.student;

  if (!student) {
    return (
      <div className="flex flex-col gap-8">
        <div className="mb-6 flex flex-col gap-2 sm:mb-8">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-40" />
        </div>
        <SkeletonDetailHeader />
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Recent classes</h2>
          <SkeletonTable rows={4} cols={3} />
        </div>
      </div>
    );
  }

  async function setAccountStatus(action: "suspend" | "reactivate") {
    setBusy(true);
    setError("");
    try {
      await fetchJson(`/api/admin/students/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "suspend" ? { action, reason } : { action }),
      });
      invalidateApi(key);
      setSuspending(false);
      setReason("");
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update this student.");
    } finally {
      setBusy(false);
    }
  }

  const facts = [student.grade, student.board, student.school, student.city].filter(Boolean);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={student.user.name}
        description={student.user.email}
        action={
          student.user.status === "SUSPENDED" ? (
            <Button
              variant="primary-lime"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                if (window.confirm(`Reactivate ${student.user.name}?`)) void setAccountStatus("reactivate");
              }}
              disabled={busy}
            >
              <RotateCcw className="h-4 w-4" aria-hidden />
              Reactivate
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-error hover:bg-error-soft"
              onClick={() => setSuspending(true)}
              disabled={busy}
            >
              <Ban className="h-4 w-4" aria-hidden />
              Suspend
            </Button>
          )
        }
      />

      {error ? (
        <p role="alert" className="text-sm font-medium text-error">
          {error}
        </p>
      ) : null}

      {suspending ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-6">
          <h3 className="text-sm font-semibold text-ink">Suspend this student</h3>
          <p className="text-xs text-muted">They will be unable to log in until reactivated.</p>
          <Textarea
            placeholder="Reason (required, kept in the audit log)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[80px]"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary-black"
              onClick={() => setAccountStatus("suspend")}
              disabled={busy || !reason.trim()}
            >
              Confirm Suspension
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSuspending(false);
                setReason("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex items-start gap-4 rounded-2xl border border-border bg-white p-6">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-surface text-muted-2">
          <UserRound className="h-8 w-8" strokeWidth={1.5} aria-hidden />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="outline">{student.user.status}</Badge>
            {student.onboardedAt ? (
              <Badge tone="lime">
                Onboarded {new Date(student.onboardedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </Badge>
            ) : (
              <Badge tone="outline">Not onboarded</Badge>
            )}
          </div>
          {facts.length > 0 ? <p className="text-sm text-muted">{facts.join(" · ")}</p> : null}
          {student.phone || student.whatsapp ? (
            <p className="text-sm text-muted">{[student.phone, student.whatsapp].filter(Boolean).join(" · ")}</p>
          ) : null}
          {student.learningGoals ? <p className="text-sm text-muted">{student.learningGoals}</p> : null}
          {student.preferredTime ? (
            <p className="text-xs text-muted-2">Prefers: {student.preferredTime}</p>
          ) : null}
          {student.onboardedBy ? (
            <p className="text-xs text-muted-2">Onboarded by {student.onboardedBy.name}</p>
          ) : null}
        </div>
      </div>

      <StudentEnrollmentPanel
        student={student}
        studentName={student.user.name}
        onSchedule={(requirementId) => {
          setScheduleTarget((prev) => ({ requirementId, nonce: (prev?.nonce ?? 0) + 1 }));
          // Let the form remount on the chosen subject, then bring it into view.
          requestAnimationFrame(() =>
            document.getElementById("schedule")?.scrollIntoView({ behavior: "smooth", block: "start" }),
          );
        }}
      />

      {/* Only offered once a subject has a teacher — the scheduler refuses
          otherwise, so showing the form earlier would just produce an error. */}
      {student.requirements.some((requirement) => requirement.assignedMentor && requirement.status === "ACTIVE") ? (
        <ScheduleClassForm
          key={scheduleTarget ? `${scheduleTarget.requirementId}:${scheduleTarget.nonce}` : "default"}
          studentId={student.id}
          preselectRequirementId={scheduleTarget?.requirementId}
          onScheduled={() => invalidateApi(key)}
        />
      ) : null}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink">Progress report</h2>
        <ProgressReportView studentId={student.id} />
      </section>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Recent classes</h2>
          <Button href={`/admin/calendar?studentId=${student.id}`} size="sm" variant="ghost">
            See on the calendar
          </Button>
        </div>
        {student.bookings.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl border border-border bg-white">
            <table className="w-full min-w-[520px] text-sm">
              <tbody>
                {student.bookings.map((booking) => (
                  <tr key={booking.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 text-muted">{new Date(booking.scheduledAt).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-ink">{booking.mentor.user.name}</td>
                    <td className="px-4 py-3 text-muted">{booking.subject.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone="outline">{booking.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">
            No classes yet. Scheduling arrives with the class calendar — until then classes are created outside this
            screen.
          </p>
        )}
      </div>
    </div>
  );
}
