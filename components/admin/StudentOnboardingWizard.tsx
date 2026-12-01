"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { toast, toastError } from "@/lib/toast";

type Options = {
  subjects: { id: string; slug: string; name: string }[];
  mentors: {
    id: string;
    name: string;
    email: string;
    status: string;
    accountActive: boolean;
    subjectIds: string[];
    subjectNames: string[];
    gradeNames: string[];
  }[];
  counsellors: { id: string; name: string; email: string; role: string }[];
};

type RequirementDraft = {
  key: string;
  subjectId: string;
  gradeLabel: string;
  goals: string;
  classesPerWeek: number;
  preferredSlots: string;
  assignedMentorId: string;
};

/** Prefill from a converted website inquiry (see app/admin/inquiries). */
export type OnboardingPrefill = {
  name?: string;
  email?: string;
  phone?: string;
  grade?: string;
  learningGoals?: string;
  preferredTime?: string;
  parentName?: string;
  parentEmail?: string;
  counsellingRequestId?: string;
  // From a lead (app/admin/leads/[id]): carried forward so nothing collected
  // during counselling has to be typed again.
  whatsapp?: string;
  board?: string;
  school?: string;
  city?: string;
  /** Subject names from the lead, matched to the catalog when options load. */
  subjectNames?: string[];
  /** Preferred slots ("Mon 17:00-18:00"), copied onto each subject. */
  slots?: string[];
  /** The demo teacher, pre-selected for the demo's subject. */
  demoMentorId?: string;
  demoSubjectId?: string;
};

const STEPS = ["Student", "Academic", "Subjects & teachers", "Parent", "Review"] as const;

function newRequirement(): RequirementDraft {
  return {
    key: crypto.randomUUID(),
    subjectId: "",
    gradeLabel: "",
    goals: "",
    classesPerWeek: 1,
    preferredSlots: "",
    assignedMentorId: "",
  };
}

export function StudentOnboardingWizard({ prefill }: { prefill?: OnboardingPrefill }) {
  const router = useRouter();
  const { data: options } = useApi<Options>("/api/counsellor/options");

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState(prefill?.name ?? "");
  const [email, setEmail] = useState(prefill?.email ?? "");
  const [phone, setPhone] = useState(prefill?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(prefill?.whatsapp ?? "");
  const [grade, setGrade] = useState(prefill?.grade ?? "");
  const [board, setBoard] = useState(prefill?.board ?? "");
  const [school, setSchool] = useState(prefill?.school ?? "");
  const [city, setCity] = useState(prefill?.city ?? "");
  const [learningGoals, setLearningGoals] = useState(prefill?.learningGoals ?? "");
  const [preferredTime, setPreferredTime] = useState(prefill?.preferredTime ?? "");
  const [assignedCounsellorId, setAssignedCounsellorId] = useState("");

  const [requirements, setRequirements] = useState<RequirementDraft[]>([newRequirement()]);
  const [seededFromLead, setSeededFromLead] = useState(false);

  // A lead's subjects become requirement rows once the catalog has loaded,
  // with its preferred slots and (for the demo subject) the demo teacher.
  useEffect(() => {
    if (seededFromLead || !options) return;
    const names = (prefill?.subjectNames ?? []).map((n) => n.toLowerCase());
    const ids = new Set(options.subjects.filter((s) => names.includes(s.name.toLowerCase())).map((s) => s.id));
    if (prefill?.demoSubjectId) ids.add(prefill.demoSubjectId);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time seed once options arrive */
    setSeededFromLead(true);
    if (ids.size === 0) return;
    setRequirements(
      [...ids].map((subjectId) => ({
        ...newRequirement(),
        subjectId,
        gradeLabel: prefill?.grade ?? "",
        preferredSlots: (prefill?.slots ?? []).join(", "),
        assignedMentorId: subjectId === prefill?.demoSubjectId ? (prefill?.demoMentorId ?? "") : "",
      })),
    );
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [seededFromLead, options, prefill]);

  const [parentName, setParentName] = useState(prefill?.parentName ?? "");
  const [parentEmail, setParentEmail] = useState(prefill?.parentEmail ?? "");
  const [parentPhone, setParentPhone] = useState("");
  const [parentRelation, setParentRelation] = useState("");

  const filledRequirements = requirements.filter((requirement) => requirement.subjectId);

  const subjectById = useMemo(
    () => new Map((options?.subjects ?? []).map((subject) => [subject.id, subject])),
    [options],
  );
  const mentorById = useMemo(() => new Map((options?.mentors ?? []).map((mentor) => [mentor.id, mentor])), [options]);

  const stepErrors = useMemo(() => {
    const issues: string[] = [];
    if (step === 0) {
      if (!name.trim()) issues.push("Enter the student's name.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) issues.push("Enter a valid email address.");
    }
    if (step === 2) {
      const ids = filledRequirements.map((requirement) => requirement.subjectId);
      if (new Set(ids).size !== ids.length) issues.push("Each subject can only be added once.");
    }
    if (step === 3 && (parentName.trim() || parentEmail.trim())) {
      if (!parentName.trim()) issues.push("Enter the parent's name, or clear the email to skip.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(parentEmail.trim())) issues.push("Enter a valid parent email address.");
      if (parentEmail.trim().toLowerCase() === email.trim().toLowerCase()) {
        issues.push("The parent needs a different email from the student.");
      }
    }
    return issues;
  }, [step, name, email, filledRequirements, parentName, parentEmail]);

  function updateRequirement(key: string, patch: Partial<RequirementDraft>) {
    setRequirements((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  async function submit() {
    setSubmitting(true);
    try {
      const result = await fetchJson<{ studentProfileId: string; warnings: string[] }>("/api/counsellor/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          whatsapp: whatsapp.trim() || undefined,
          grade: grade.trim() || undefined,
          board: board.trim() || undefined,
          school: school.trim() || undefined,
          city: city.trim() || undefined,
          learningGoals: learningGoals.trim() || undefined,
          preferredTime: preferredTime.trim() || undefined,
          assignedCounsellorId: assignedCounsellorId || undefined,
          requirements: filledRequirements.map((requirement) => ({
            subjectId: requirement.subjectId,
            gradeLabel: requirement.gradeLabel.trim() || undefined,
            goals: requirement.goals.trim() || undefined,
            classesPerWeek: requirement.classesPerWeek,
            preferredSlots: requirement.preferredSlots
              .split(",")
              .map((slot) => slot.trim())
              .filter(Boolean),
            assignedMentorId: requirement.assignedMentorId || undefined,
          })),
          parent:
            parentName.trim() && parentEmail.trim()
              ? {
                  name: parentName.trim(),
                  email: parentEmail.trim(),
                  phone: parentPhone.trim() || undefined,
                  relation: parentRelation.trim() || undefined,
                }
              : undefined,
          counsellingRequestId: prefill?.counsellingRequestId,
        }),
      });

      invalidateApi("/api/counsellor/students");
      invalidateApi("/api/admin/students");
      invalidateApi("/api/counselling-requests");
      invalidateApi("/api/admin/leads");
      toast.success("Student onboarded", {
        description: result.warnings.length > 0 ? result.warnings.join("\n") : undefined,
      });
      router.push(`/admin/students/${result.studentProfileId}`);
    } catch (submitError) {
      toastError(submitError, "Could not onboard this student.");
      setSubmitting(false);
    }
  }

  if (!options) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Step rail */}
      <ol className="flex flex-wrap gap-2" aria-label="Onboarding steps">
        {STEPS.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(index)}
              // Jumping forward past an invalid step would submit bad data;
              // going back is always safe.
              disabled={index > step && stepErrors.length > 0}
              aria-current={index === step ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150",
                index === step
                  ? "border-ink bg-ink text-white"
                  : index < step
                    ? "border-border bg-white text-ink hover:border-ink/40"
                    : "border-border bg-white text-muted-2",
              )}
            >
              {index < step ? <Check className="h-3.5 w-3.5" aria-hidden /> : <span>{index + 1}</span>}
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="rounded-2xl border border-border bg-white p-6">
        {step === 0 ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="ob-name">
              <Input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </FormField>
            <FormField
              label="Email"
              htmlFor="ob-email"
              hint="Used as their login. An existing student with this email is updated, never duplicated."
            >
              <Input id="ob-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </FormField>
            <FormField label="Phone" htmlFor="ob-phone">
              <Input id="ob-phone" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
            </FormField>
            <FormField label="WhatsApp" htmlFor="ob-whatsapp">
              <Input id="ob-whatsapp" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} autoComplete="off" />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Counsellor" htmlFor="ob-counsellor" hint="Who coordinates this student's classes and payments.">
                <Select id="ob-counsellor" value={assignedCounsellorId} onChange={(e) => setAssignedCounsellorId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {options.counsellors.map((counsellor) => (
                    <option key={counsellor.id} value={counsellor.id}>
                      {counsellor.name} — {counsellor.role.toLowerCase().replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Class / grade" htmlFor="ob-grade">
              <Input id="ob-grade" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="e.g. Class 9" />
            </FormField>
            <FormField label="Board" htmlFor="ob-board">
              <Input id="ob-board" value={board} onChange={(e) => setBoard(e.target.value)} placeholder="e.g. CBSE" />
            </FormField>
            <FormField label="School" htmlFor="ob-school">
              <Input id="ob-school" value={school} onChange={(e) => setSchool(e.target.value)} />
            </FormField>
            <FormField label="City" htmlFor="ob-city">
              <Input id="ob-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Learning goals" htmlFor="ob-goals">
                <Textarea
                  id="ob-goals"
                  value={learningGoals}
                  onChange={(e) => setLearningGoals(e.target.value)}
                  className="min-h-[90px]"
                  placeholder="What does this student need help with?"
                />
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField label="Preferred class times" htmlFor="ob-time">
                <Input
                  id="ob-time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  placeholder="e.g. Weekday evenings after 5pm"
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              A teacher is assigned per subject, so a student taking two subjects can have two teachers. You can leave a
              subject unassigned and come back to it — classes can only be scheduled once a teacher is set.
            </p>

            {requirements.map((requirement, index) => {
              const mentorsForSubject = options.mentors.filter((mentor) =>
                mentor.subjectIds.includes(requirement.subjectId),
              );
              const otherMentors = options.mentors.filter(
                (mentor) => !mentor.subjectIds.includes(requirement.subjectId),
              );
              const chosen = requirement.assignedMentorId ? mentorById.get(requirement.assignedMentorId) : undefined;
              const mismatch =
                chosen && requirement.subjectId ? !chosen.subjectIds.includes(requirement.subjectId) : false;

              return (
                <div key={requirement.key} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ink">Subject {index + 1}</h3>
                    {requirements.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setRequirements((prev) => prev.filter((item) => item.key !== requirement.key))}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-error-soft hover:text-error"
                        aria-label={`Remove subject ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Subject" htmlFor={`ob-subject-${requirement.key}`}>
                      <Select
                        id={`ob-subject-${requirement.key}`}
                        value={requirement.subjectId}
                        onChange={(e) =>
                          updateRequirement(requirement.key, { subjectId: e.target.value, assignedMentorId: "" })
                        }
                      >
                        <option value="">Select a subject</option>
                        {options.subjects.map((subject) => (
                          <option key={subject.id} value={subject.id}>
                            {subject.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>

                    <FormField label="Teacher" htmlFor={`ob-mentor-${requirement.key}`}>
                      <Select
                        id={`ob-mentor-${requirement.key}`}
                        value={requirement.assignedMentorId}
                        disabled={!requirement.subjectId}
                        onChange={(e) => updateRequirement(requirement.key, { assignedMentorId: e.target.value })}
                      >
                        <option value="">Assign later</option>
                        {mentorsForSubject.length > 0 ? (
                          <optgroup label="Teaches this subject">
                            {mentorsForSubject.map((mentor) => (
                              <option key={mentor.id} value={mentor.id}>
                                {mentor.name}
                                {mentor.accountActive ? "" : " — hasn't set a password yet"}
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                        {otherMentors.length > 0 ? (
                          <optgroup label="Other active teachers">
                            {otherMentors.map((mentor) => (
                              <option key={mentor.id} value={mentor.id}>
                                {mentor.name}
                                {mentor.subjectNames.length > 0 ? ` (${mentor.subjectNames.join(", ")})` : " (no subjects listed)"}
                                {mentor.accountActive ? "" : " — hasn't set a password yet"}
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                      </Select>
                    </FormField>

                    <FormField label="Class label" htmlFor={`ob-grade-${requirement.key}`}>
                      <Input
                        id={`ob-grade-${requirement.key}`}
                        value={requirement.gradeLabel}
                        onChange={(e) => updateRequirement(requirement.key, { gradeLabel: e.target.value })}
                        placeholder={grade || "e.g. Class 9"}
                      />
                    </FormField>

                    <FormField label="Classes per week" htmlFor={`ob-cpw-${requirement.key}`}>
                      <Input
                        id={`ob-cpw-${requirement.key}`}
                        type="number"
                        min={1}
                        max={14}
                        value={requirement.classesPerWeek}
                        onChange={(e) =>
                          updateRequirement(requirement.key, {
                            classesPerWeek: Math.max(1, Math.min(14, Number(e.target.value) || 1)),
                          })
                        }
                      />
                    </FormField>

                    <div className="sm:col-span-2">
                      <FormField
                        label="Preferred slots"
                        htmlFor={`ob-slots-${requirement.key}`}
                        hint="Comma separated, e.g. Mon 17:00, Thu 17:00"
                      >
                        <Input
                          id={`ob-slots-${requirement.key}`}
                          value={requirement.preferredSlots}
                          onChange={(e) => updateRequirement(requirement.key, { preferredSlots: e.target.value })}
                        />
                      </FormField>
                    </div>

                    <div className="sm:col-span-2">
                      <FormField label="Goals for this subject" htmlFor={`ob-sgoals-${requirement.key}`}>
                        <Textarea
                          id={`ob-sgoals-${requirement.key}`}
                          value={requirement.goals}
                          onChange={(e) => updateRequirement(requirement.key, { goals: e.target.value })}
                          className="min-h-[70px]"
                        />
                      </FormField>
                    </div>
                  </div>

                  {mismatch ? (
                    <p className="flex items-start gap-2 text-xs text-muted">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
                      {chosen!.name} doesn&apos;t list this subject on their profile. The assignment will still be saved —
                      add the subject to their profile so matching stays accurate.
                    </p>
                  ) : null}
                </div>
              );
            })}

            <Button
              type="button"
              size="sm"
              variant="secondary-outline"
              className="w-fit gap-1.5"
              onClick={() => setRequirements((prev) => [...prev, newRequirement()])}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add another subject
            </Button>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              Adding a parent provisions their account and emails them a set-password link. They&apos;ll be able to see
              classes, attendance, results and payment status for this student — and nobody else&apos;s. Leave blank to skip.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="Parent name" htmlFor="ob-parent-name">
                <Input id="ob-parent-name" value={parentName} onChange={(e) => setParentName(e.target.value)} autoComplete="off" />
              </FormField>
              <FormField label="Parent email" htmlFor="ob-parent-email">
                <Input
                  id="ob-parent-email"
                  type="email"
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Parent phone" htmlFor="ob-parent-phone">
                <Input id="ob-parent-phone" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} autoComplete="off" />
              </FormField>
              <FormField label="Relation" htmlFor="ob-parent-relation">
                <Input
                  id="ob-parent-relation"
                  value={parentRelation}
                  onChange={(e) => setParentRelation(e.target.value)}
                  placeholder="e.g. Mother"
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <dl className="flex flex-col divide-y divide-border text-sm">
            <ReviewRow label="Student">
              {name || "—"}
              <span className="block text-xs text-muted">{email || "no email"}</span>
            </ReviewRow>
            <ReviewRow label="Contact">{[phone, whatsapp].filter(Boolean).join(" · ") || "—"}</ReviewRow>
            <ReviewRow label="Academic">
              {[grade, board, school, city].filter(Boolean).join(" · ") || "—"}
            </ReviewRow>
            <ReviewRow label="Counsellor">
              {options.counsellors.find((c) => c.id === assignedCounsellorId)?.name ?? "Unassigned"}
            </ReviewRow>
            <ReviewRow label="Subjects">
              {filledRequirements.length === 0 ? (
                "None yet"
              ) : (
                <ul className="flex flex-col gap-1">
                  {filledRequirements.map((requirement) => {
                    const mentor = requirement.assignedMentorId ? mentorById.get(requirement.assignedMentorId) : undefined;
                    return (
                      <li key={requirement.key} className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{subjectById.get(requirement.subjectId)?.name}</span>
                        <span className="text-xs text-muted">
                          {requirement.classesPerWeek}×/week
                          {requirement.gradeLabel ? ` · ${requirement.gradeLabel}` : ""}
                        </span>
                        {mentor ? (
                          <Badge tone="lime">{mentor.name}</Badge>
                        ) : (
                          <Badge tone="outline">No teacher yet</Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </ReviewRow>
            <ReviewRow label="Parent">
              {parentName && parentEmail ? (
                <>
                  {parentName}
                  <span className="block text-xs text-muted">{parentEmail}</span>
                </>
              ) : (
                "Not linked"
              )}
            </ReviewRow>
            {prefill?.counsellingRequestId ? (
              <ReviewRow label="Inquiry">Will be marked converted and closed</ReviewRow>
            ) : null}
          </dl>
        ) : null}
      </div>

      {stepErrors.length > 0 ? (
        <ul className="flex flex-col gap-1" role="alert">
          {stepErrors.map((issue) => (
            <li key={issue} className="text-sm font-medium text-error">
              {issue}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5"
          disabled={step === 0 || submitting}
          onClick={() => setStep((prev) => Math.max(0, prev - 1))}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back
        </Button>

        {step < STEPS.length - 1 ? (
          <Button
            type="button"
            variant="primary-black"
            size="sm"
            className="gap-1.5"
            disabled={stepErrors.length > 0}
            onClick={() => setStep((prev) => Math.min(STEPS.length - 1, prev + 1))}
          >
            Next
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary-lime"
            size="sm"
            className="gap-1.5"
            disabled={submitting || stepErrors.length > 0 || !name.trim() || !email.trim()}
            onClick={submit}
          >
            <Check className="h-4 w-4" aria-hidden />
            {submitting ? "Onboarding…" : "Complete onboarding"}
          </Button>
        )}
      </div>
    </div>
  );
}

function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
      <dt className="text-xs uppercase tracking-wide text-muted-2">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}
