"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, GraduationCap } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonForm } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { fetchWithToast } from "@/lib/toast";
import {
  CLASS_LEVELS,
  EXAM_TRACKS,
  LANGUAGES,
  STREAMS,
  examTracksApply,
  presetForClass,
  streamApplies,
} from "@/lib/curriculum/stage";
import type { CatalogResponse } from "@/components/curriculum/types";

type OptionsResponse = CatalogResponse & {
  availableSyllabi: { boardId: string; classLevel: number; subjectId: string; academicYearId: string }[];
};

type ProfileResponse = {
  profile: {
    boardId: string;
    classLevel: number;
    academicYearId: string;
    subjectIds: string[];
    stream: string | null;
    preferredLanguage: string;
    learningGoals: string | null;
    upcomingExam: string | null;
    difficultTopics: string | null;
    examTracks: string[];
  } | null;
};

type Form = {
  classLevel: number | null;
  boardId: string;
  academicYearId: string;
  subjectIds: string[];
  stream: string;
  preferredLanguage: string;
  learningGoals: string;
  upcomingExam: string;
  difficultTopics: string;
  examTracks: string[];
};

const STEPS = ["Class & board", "Subjects", "A little more"] as const;

export default function AcademicOnboardingPage() {
  const options = useApi<OptionsResponse>("/api/curriculum/options");
  const existing = useApi<ProfileResponse>("/api/academic-profile/me");

  if (options.error || existing.error) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Not available yet"
        description={options.error ?? existing.error ?? "Please try again later."}
      />
    );
  }
  if (!options.data || !existing.data) return <SkeletonForm fields={4} />;

  // Keyed so a refetch re-seeds the form from saved data.
  return <Wizard key={JSON.stringify(existing.data.profile)} options={options.data} profile={existing.data.profile} />;
}

function Wizard({ options, profile }: { options: OptionsResponse; profile: ProfileResponse["profile"] }) {
  const router = useRouter();
  const currentYear = options.academicYears.find((y) => y.isCurrent) ?? options.academicYears[0];
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>({
    classLevel: profile?.classLevel ?? null,
    boardId: profile?.boardId ?? (options.boards.length === 1 ? options.boards[0].id : ""),
    academicYearId: profile?.academicYearId ?? currentYear?.id ?? "",
    subjectIds: profile?.subjectIds ?? [],
    stream: profile?.stream ?? "",
    preferredLanguage: profile?.preferredLanguage ?? "en",
    learningGoals: profile?.learningGoals ?? "",
    upcomingExam: profile?.upcomingExam ?? "",
    difficultTopics: profile?.difficultTopics ?? "",
    examTracks: profile?.examTracks ?? [],
  });
  const update = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const young = form.classLevel !== null && form.classLevel <= 5;

  const available = useMemo(() => {
    const set = new Set<string>();
    for (const s of options.availableSyllabi) {
      if (s.boardId === form.boardId && s.classLevel === form.classLevel && s.academicYearId === form.academicYearId) set.add(s.subjectId);
    }
    return set;
  }, [options.availableSyllabi, form.boardId, form.classLevel, form.academicYearId]);

  const stepValid = [
    Boolean(form.classLevel && form.boardId && form.academicYearId),
    form.subjectIds.length > 0,
    true,
  ];

  async function save() {
    if (!form.classLevel) return;
    setSaving(true);
    const res = await fetchWithToast(
      "/api/academic-profile/me",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: form.boardId,
          classLevel: form.classLevel,
          academicYearId: form.academicYearId,
          subjectIds: form.subjectIds,
          stream: streamApplies(form.classLevel) && form.stream ? form.stream : null,
          preferredLanguage: form.preferredLanguage,
          learningGoals: form.learningGoals || null,
          upcomingExam: form.upcomingExam || null,
          difficultTopics: form.difficultTopics || null,
          examTracks: examTracksApply(form.classLevel) ? form.examTracks : [],
        }),
      },
      { error: "We couldn't save that. Please try again.", success: young ? "All set — great job!" : "Learning profile saved" },
    );
    setSaving(false);
    if (res) {
      invalidateApi("/api/academic-profile/me");
      router.push("/student/dashboard");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title={profile ? "Your learning profile" : "Let’s set up your learning"}
        description="Your class, board and subjects decide which syllabus your practice and tests follow. We only ask what we need."
      />

      <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium sm:text-sm",
              index === step ? "border-ink bg-ink text-white" : index < step ? "border-border bg-lime-soft text-ink" : "border-border bg-white text-muted",
            )}
          >
            {index < step ? <Check className="h-4 w-4" aria-hidden /> : <span>{index + 1}</span>}
            <span className="truncate">{label}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-white p-4 sm:p-6">
        {step === 0 ? (
          <>
            <Field label="Which class are you in?">
              <div className="grid grid-cols-5 gap-2">
                {CLASS_LEVELS.map((c) => (
                  <ChoiceButton key={c} selected={form.classLevel === c} onClick={() => update({ classLevel: c })} className="h-14 text-lg">
                    {c}
                  </ChoiceButton>
                ))}
              </div>
              {form.classLevel ? (
                <p className="mt-2 text-xs text-muted">
                  {presetForClass(form.classLevel).label} stage ({presetForClass(form.classLevel).classRange})
                  {young ? " — a parent or guardian is welcome to help fill this in." : ""}
                </p>
              ) : null}
            </Field>

            <Field label="Which board is your school?">
              {options.boards.length === 0 ? (
                <p className="text-sm text-muted">No boards are set up yet. Please check back soon.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {options.boards.map((b) => (
                    <ChoiceButton key={b.id} selected={form.boardId === b.id} onClick={() => update({ boardId: b.id })}>
                      {b.name}
                    </ChoiceButton>
                  ))}
                </div>
              )}
            </Field>

            <Field label="Academic year">
              <Select value={form.academicYearId} onChange={(e) => update({ academicYearId: e.target.value })}>
                {options.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>{y.label}{y.isCurrent ? " (this year)" : ""}</option>
                ))}
              </Select>
            </Field>
          </>
        ) : step === 1 ? (
          <>
            <Field label={young ? "Which subjects do you study?" : "Pick your subjects"}>
              <div className="grid gap-2 sm:grid-cols-2">
                {options.subjects.map((s) => {
                  const selected = form.subjectIds.includes(s.id);
                  return (
                    <ChoiceButton
                      key={s.id}
                      selected={selected}
                      onClick={() =>
                        update({ subjectIds: selected ? form.subjectIds.filter((id) => id !== s.id) : [...form.subjectIds, s.id] })
                      }
                      className="justify-between"
                    >
                      <span>{s.name}</span>
                      <span className={cn("text-[11px] font-normal", selected ? "text-white/70" : "text-muted")}>
                        {available.has(s.id) ? "Syllabus ready" : "Coming soon"}
                      </span>
                    </ChoiceButton>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">
                “Coming soon” subjects are saved too — they’ll switch on automatically once that syllabus is published.
              </p>
            </Field>

            {form.classLevel && streamApplies(form.classLevel) ? (
              <Field label="Your stream">
                <Select value={form.stream} onChange={(e) => update({ stream: e.target.value })}>
                  <option value="">Choose…</option>
                  {STREAMS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </>
        ) : (
          <>
            <Field label="Preferred language">
              <Select value={form.preferredLanguage} onChange={(e) => update({ preferredLanguage: e.target.value })}>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="What would you like to get better at? (optional)">
              <Textarea rows={2} maxLength={500} value={form.learningGoals} onChange={(e) => update({ learningGoals: e.target.value })} placeholder={young ? "e.g. times tables, reading faster" : "e.g. score 90+ in boards, strengthen algebra"} />
            </Field>
            <Field label="Any topics you find hard? (optional)">
              <Textarea rows={2} maxLength={500} value={form.difficultTopics} onChange={(e) => update({ difficultTopics: e.target.value })} />
            </Field>
            {!young ? (
              <Field label="Upcoming exam (optional)">
                <Input maxLength={200} value={form.upcomingExam} onChange={(e) => update({ upcomingExam: e.target.value })} placeholder="e.g. Half-yearly exams in September" />
              </Field>
            ) : null}
            {form.classLevel && examTracksApply(form.classLevel) ? (
              <Field label="Preparing for a competitive exam? (optional)">
                <div className="flex flex-wrap gap-2">
                  {EXAM_TRACKS.map((t) => {
                    const selected = form.examTracks.includes(t.value);
                    return (
                      <ChoiceButton
                        key={t.value}
                        selected={selected}
                        onClick={() =>
                          update({ examTracks: selected ? form.examTracks.filter((v) => v !== t.value) : [...form.examTracks, t.value] })
                        }
                        className="h-10 w-auto px-4 text-sm"
                      >
                        {t.label}
                      </ChoiceButton>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-muted">Leave empty if you only want school preparation.</p>
              </Field>
            ) : null}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>Back</Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!stepValid[step]}>Next</Button>
        ) : (
          <Button onClick={save} disabled={saving || !stepValid[0] || !stepValid[1]}>{saving ? "Saving…" : profile ? "Save changes" : "Finish"}</Button>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-ink">{label}</p>
      {children}
    </div>
  );
}

function ChoiceButton({
  selected,
  onClick,
  children,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex min-h-12 w-full items-center gap-2 rounded-xl border px-4 py-2 text-left text-[15px] font-medium transition-colors",
        selected ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/40",
        className,
      )}
    >
      {children}
    </button>
  );
}
