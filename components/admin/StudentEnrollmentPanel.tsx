"use client";

import { useState } from "react";
import { RecommendedTeachers } from "@/components/admin/RecommendedTeachers";
import { AlertTriangle, Plus, UserPlus } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { toast, toastError } from "@/lib/toast";

type Options = {
  subjects: { id: string; name: string }[];
  mentors: { id: string; name: string; accountActive: boolean; subjectIds: string[]; subjectNames: string[] }[];
  counsellors: { id: string; name: string; role: string }[];
};

export type StudentEnrollment = {
  id: string;
  assignedCounsellor: { id: string; name: string } | null;
  requirements: {
    id: string;
    gradeLabel: string | null;
    goals: string | null;
    classesPerWeek: number;
    preferredSlots: string[];
    status: string;
    assignedAt: string | null;
    subject: { id: string; name: string };
    assignedMentor: { id: string; status: string; user: { name: string } } | null;
    assignedBy: { name: string } | null;
    subjectMismatch: boolean;
  }[];
  parentLinks: {
    id: string;
    status: string;
    parent: { id: string; user: { id: string; name: string; email: string; status: string } };
  }[];
};

const REQUIREMENT_STATUS_TONE: Record<string, "lime" | "outline" | "ink"> = {
  ACTIVE: "lime",
  PAUSED: "outline",
  COMPLETED: "outline",
  DROPPED: "ink",
};

/**
 * Subject requirements, teacher assignments, the owning counsellor and linked
 * parents for one student — the counsellor's working surface after onboarding.
 * Reads /api/counsellor/students/[id]; every mutation invalidates that key so
 * the page and this panel never disagree.
 */
export function StudentEnrollmentPanel({
  student,
  studentName,
  onSchedule,
}: {
  student: StudentEnrollment;
  studentName: string;
  /** Opens the class scheduler on one subject. */
  onSchedule?: (requirementId: string) => void;
}) {
  const { data: options } = useApi<Options>("/api/counsellor/options");
  const [busy, setBusy] = useState(false);

  const [reassigning, setReassigning] = useState<string | null>(null);
  const [reassignMentorId, setReassignMentorId] = useState("");
  const [reassignReason, setReassignReason] = useState("");

  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectId, setNewSubjectId] = useState("");
  const [newMentorId, setNewMentorId] = useState("");
  const [newClassesPerWeek, setNewClassesPerWeek] = useState(1);

  const [addingParent, setAddingParent] = useState(false);
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  function refresh() {
    invalidateApi(`/api/counsellor/students/${student.id}`);
  }

  async function call(url: string, body: unknown, method: "POST" | "PATCH" = "PATCH", successMessage?: string) {
    setBusy(true);
    try {
      const result = await fetchJson<{ subjectMismatch?: boolean }>(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      refresh();
      if (successMessage) toast.success(successMessage);
      return result;
    } catch (callError) {
      toastError(callError);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submitReassign(requirementId: string, hadTeacher: boolean) {
    const result = await call(`/api/counsellor/students/${student.id}/requirements/${requirementId}`, {
      assignedMentorId: reassignMentorId || null,
      reason: reassignReason.trim() || undefined,
    });
    if (!result) return;
    setReassigning(null);
    setReassignMentorId("");
    setReassignReason("");
    toast.success(hadTeacher ? "Teacher reassigned" : "Teacher assigned", {
      description: hadTeacher ? "Both teachers have been notified." : "The teacher has been notified.",
    });
  }

  async function setRequirementStatus(requirementId: string, status: string) {
    await call(`/api/counsellor/students/${student.id}/requirements/${requirementId}`, { status }, "PATCH", "Subject status updated");
  }

  async function submitNewSubject() {
    if (!newSubjectId) return;
    const result = await call(
      `/api/counsellor/students/${student.id}/requirements`,
      {
        subjectId: newSubjectId,
        assignedMentorId: newMentorId || undefined,
        classesPerWeek: newClassesPerWeek,
        preferredSlots: [],
      },
      "POST",
      "Subject added",
    );
    if (!result) return;
    setAddingSubject(false);
    setNewSubjectId("");
    setNewMentorId("");
    setNewClassesPerWeek(1);
  }

  async function submitNewParent() {
    if (!parentName.trim() || !parentEmail.trim()) return;
    const result = await call(
      `/api/counsellor/students/${student.id}/parents`,
      { name: parentName.trim(), email: parentEmail.trim() },
      "POST",
    );
    if (!result) return;
    setAddingParent(false);
    setParentName("");
    setParentEmail("");
    toast.success("Parent linked", {
      description: "If the account is new, they've been emailed a set-password link.",
    });
  }

  async function changeCounsellor(counsellorId: string) {
    await call(`/api/counsellor/students/${student.id}`, { assignedCounsellorId: counsellorId || null }, "PATCH", "Counsellor updated");
  }

  const alreadyAdded = new Set(student.requirements.map((r) => r.subject.id));
  const availableSubjects = (options?.subjects ?? []).filter((subject) => !alreadyAdded.has(subject.id));

  return (
    <div className="flex flex-col gap-8">
      {/* Counsellor ------------------------------------------------------ */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-ink">Counsellor</h2>
        <div className="max-w-sm">
          <Select
            aria-label="Assigned counsellor"
            value={student.assignedCounsellor?.id ?? ""}
            disabled={busy || !options}
            onChange={(e) => changeCounsellor(e.target.value)}
          >
            <option value="">Unassigned</option>
            {(options?.counsellors ?? []).map((counsellor) => (
              <option key={counsellor.id} value={counsellor.id}>
                {counsellor.name} — {counsellor.role.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </div>
      </section>

      {/* Subjects & teachers --------------------------------------------- */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Subjects &amp; teachers</h2>
          {availableSubjects.length > 0 ? (
            <Button
              size="sm"
              variant="primary-black"
              className="gap-1.5"
              onClick={() => setAddingSubject((v) => !v)}
              disabled={busy}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add subject
            </Button>
          ) : null}
        </div>

        {addingSubject ? (
          <div className="grid gap-4 rounded-2xl border border-border bg-white p-5 sm:grid-cols-3">
            <FormField label="Subject" htmlFor="add-subject">
              <Select id="add-subject" value={newSubjectId} onChange={(e) => setNewSubjectId(e.target.value)}>
                <option value="">Select</option>
                {availableSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Teacher" htmlFor="add-mentor">
              <Select
                id="add-mentor"
                value={newMentorId}
                disabled={!newSubjectId}
                onChange={(e) => setNewMentorId(e.target.value)}
              >
                <option value="">Assign later</option>
                {(options?.mentors ?? []).map((mentor) => (
                  <option key={mentor.id} value={mentor.id}>
                    {mentor.name}
                    {mentor.subjectIds.includes(newSubjectId) ? "" : " — doesn't list this subject"}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Classes per week" htmlFor="add-cpw">
              <Input
                id="add-cpw"
                type="number"
                min={1}
                max={14}
                value={newClassesPerWeek}
                onChange={(e) => setNewClassesPerWeek(Math.max(1, Math.min(14, Number(e.target.value) || 1)))}
              />
            </FormField>
            <div className="flex items-center gap-2 sm:col-span-3">
              <Button size="sm" variant="primary-lime" onClick={submitNewSubject} disabled={busy || !newSubjectId}>
                Add
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAddingSubject(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {student.requirements.length === 0 ? (
          <p className="text-sm text-muted">
            No subjects yet. Add one to assign a teacher — classes can only be scheduled against a subject with a
            teacher.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {student.requirements.map((requirement) => {
              const isReassigning = reassigning === requirement.id;
              const hadTeacher = Boolean(requirement.assignedMentor);

              return (
                <div key={requirement.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-ink">{requirement.subject.name}</h3>
                        <Badge tone={REQUIREMENT_STATUS_TONE[requirement.status] ?? "outline"}>
                          {requirement.status}
                        </Badge>
                        {requirement.gradeLabel ? <Badge tone="outline">{requirement.gradeLabel}</Badge> : null}
                      </div>
                      <p className="text-sm text-muted">
                        {requirement.assignedMentor ? (
                          <>
                            Teacher: <span className="font-medium text-ink">{requirement.assignedMentor.user.name}</span>
                            {requirement.assignedBy ? ` · assigned by ${requirement.assignedBy.name}` : ""}
                          </>
                        ) : (
                          "No teacher assigned yet"
                        )}
                      </p>
                      <p className="text-xs text-muted-2">
                        {requirement.classesPerWeek}×/week
                        {requirement.preferredSlots.length > 0 ? ` · ${requirement.preferredSlots.join(", ")}` : ""}
                      </p>
                      {requirement.goals ? <p className="text-sm text-muted">{requirement.goals}</p> : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {/* Once a subject has a teacher, the natural next step is
                          its timetable — this opens the scheduler on it. */}
                      {onSchedule && hadTeacher && requirement.status === "ACTIVE" ? (
                        <Button
                          size="sm"
                          variant="primary-lime"
                          disabled={busy}
                          onClick={() => onSchedule(requirement.id)}
                        >
                          Schedule classes
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="secondary-outline"
                        disabled={busy}
                        onClick={() => {
                          setReassigning(isReassigning ? null : requirement.id);
                          setReassignMentorId(requirement.assignedMentor?.id ?? "");
                          setReassignReason("");
                        }}
                      >
                        {hadTeacher ? "Change teacher" : "Assign teacher"}
                      </Button>
                      {requirement.status === "ACTIVE" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setRequirementStatus(requirement.id, "PAUSED")}
                        >
                          Pause
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setRequirementStatus(requirement.id, "ACTIVE")}
                        >
                          Resume
                        </Button>
                      )}
                    </div>
                  </div>

                  {requirement.subjectMismatch && requirement.assignedMentor ? (
                    <p className="flex items-start gap-2 text-xs text-muted">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
                      {requirement.assignedMentor.user.name} doesn&apos;t list {requirement.subject.name} on their
                      profile. Add it there so subject matching stays accurate.
                    </p>
                  ) : null}

                  {isReassigning ? (
                    <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
                      <RecommendedTeachers
                        subjectId={requirement.subject.id}
                        gradeLabel={requirement.gradeLabel}
                        preferredSlots={requirement.preferredSlots}
                        selectedMentorId={reassignMentorId}
                        onPick={setReassignMentorId}
                      />
                      <FormField label="Teacher" htmlFor={`reassign-${requirement.id}`}>
                        <Select
                          id={`reassign-${requirement.id}`}
                          value={reassignMentorId}
                          onChange={(e) => setReassignMentorId(e.target.value)}
                        >
                          <option value="">Unassign</option>
                          {(options?.mentors ?? []).map((mentor) => (
                            <option key={mentor.id} value={mentor.id}>
                              {mentor.name}
                              {mentor.subjectIds.includes(requirement.subject.id)
                                ? ""
                                : " — doesn't list this subject"}
                              {mentor.accountActive ? "" : " · no password set"}
                            </option>
                          ))}
                        </Select>
                      </FormField>

                      {hadTeacher ? (
                        <FormField
                          label="Reason"
                          htmlFor={`reason-${requirement.id}`}
                          hint="Required when moving a subject to a different teacher — kept in the audit log."
                        >
                          <Textarea
                            id={`reason-${requirement.id}`}
                            value={reassignReason}
                            onChange={(e) => setReassignReason(e.target.value)}
                            className="min-h-[70px]"
                          />
                        </FormField>
                      ) : null}

                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="primary-black"
                          disabled={
                            busy ||
                            reassignMentorId === (requirement.assignedMentor?.id ?? "") ||
                            (hadTeacher && !reassignReason.trim())
                          }
                          onClick={() => submitReassign(requirement.id, hadTeacher)}
                        >
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setReassigning(null)} disabled={busy}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Parents --------------------------------------------------------- */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Parents</h2>
          <Button
            size="sm"
            variant="primary-black"
            className="gap-1.5"
            onClick={() => setAddingParent((v) => !v)}
            disabled={busy}
          >
            <UserPlus className="h-4 w-4" aria-hidden />
            Link parent
          </Button>
        </div>

        {addingParent ? (
          <div className="grid gap-4 rounded-2xl border border-border bg-white p-5 sm:grid-cols-2">
            <FormField label="Parent name" htmlFor="link-parent-name">
              <Input id="link-parent-name" value={parentName} onChange={(e) => setParentName(e.target.value)} autoComplete="off" />
            </FormField>
            <FormField
              label="Parent email"
              htmlFor="link-parent-email"
              hint="A new address gets an account and a set-password email; an existing parent is reused."
            >
              <Input
                id="link-parent-email"
                type="email"
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                autoComplete="off"
              />
            </FormField>
            <div className="flex items-center gap-2 sm:col-span-2">
              <Button
                size="sm"
                variant="primary-lime"
                onClick={submitNewParent}
                disabled={busy || !parentName.trim() || !parentEmail.trim()}
              >
                Link parent
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAddingParent(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {student.parentLinks.length === 0 ? (
          <p className="text-sm text-muted">
            No parent linked. A linked parent can see {studentName}&apos;s classes, attendance, results and payment
            status — and no other student&apos;s.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
            {student.parentLinks.map((link) => (
              <div key={link.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{link.parent.user.name}</p>
                  <p className="truncate text-xs text-muted">{link.parent.user.email}</p>
                </div>
                <Badge tone={link.status === "APPROVED" ? "lime" : "outline"}>{link.status}</Badge>
                <Badge tone="outline">{link.parent.user.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
