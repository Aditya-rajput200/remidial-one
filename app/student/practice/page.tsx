"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Compass, Dumbbell, GraduationCap, RotateCcw, Target, Timer, TrendingUp } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonCardGrid } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { DIFFICULTY_LEVELS } from "@/lib/questionbank/difficulty";

type Topic = { id: string; name: string; parentTopicId: string | null; questionCount: number };
type Chapter = { id: string; name: string; questionCount: number; topics: Topic[] };
type Subject = { subjectId: string; subjectName: string; syllabusReady: boolean; chapters: Chapter[] };
type Options = {
  hasProfile: boolean;
  classLevel?: number;
  stage?: "FOUNDATION" | "CONCEPTUAL" | "EXCELLENCE";
  practiceSetSize?: { min: number; max: number };
  subjects: Subject[];
};

type Kind = "PRACTICE" | "CHAPTER" | "FULL_SYLLABUS" | "DIAGNOSTIC" | "REMEDIAL" | "REVISION" | "EXAM_READINESS";

const KINDS: { kind: Kind; title: string; blurb: string; icon: typeof Dumbbell; needsChapters: boolean; olderOnly?: boolean }[] = [
  { kind: "PRACTICE", title: "Practice", blurb: "A short set. Check each answer as you go.", icon: Dumbbell, needsChapters: true },
  { kind: "REVISION", title: "Revision", blurb: "Topics due for a memory check.", icon: RotateCcw, needsChapters: false },
  { kind: "REMEDIAL", title: "Strengthen", blurb: "Your weakest topics, starting a little easier.", icon: TrendingUp, needsChapters: false },
  { kind: "DIAGNOSTIC", title: "Starting-point check", blurb: "A short check-up across the subject.", icon: Compass, needsChapters: false },
  { kind: "CHAPTER", title: "Chapter test", blurb: "One chapter, mixed difficulty, results at the end.", icon: Target, needsChapters: true },
  { kind: "FULL_SYLLABUS", title: "Full syllabus test", blurb: "Everything so far, like a real exam.", icon: GraduationCap, needsChapters: false, olderOnly: true },
  { kind: "EXAM_READINESS", title: "Exam readiness", blurb: "Timed, board-style, with past-paper questions.", icon: Timer, needsChapters: false, olderOnly: true },
];

export default function PracticeCentrePage() {
  const router = useRouter();
  const { data, error } = useApi<Options>("/api/student/practice/options");
  const [subjectId, setSubjectId] = useState<string>("");
  const [kind, setKind] = useState<Kind>("PRACTICE");
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [level, setLevel] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);

  const young = data?.stage === "FOUNDATION";
  const subjects = data?.subjects ?? [];
  const subject = subjects.find((s) => s.subjectId === (subjectId || subjects.find((x) => x.syllabusReady)?.subjectId));
  const available = useMemo(() => subject?.chapters.filter((c) => c.questionCount > 0) ?? [], [subject]);

  if (error) return <EmptyState icon={BookOpenCheck} title="Practice isn't available yet" description={error} />;
  if (!data) return <SkeletonCardGrid count={3} />;
  if (!data.hasProfile) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="First, tell us your class and board"
        description="Practice follows your own syllabus, so we need your class, board and subjects."
        action={<Button href="/student/onboarding/academic">Set up my learning</Button>}
      />
    );
  }
  if (!subjects.some((s) => s.syllabusReady)) {
    return (
      <EmptyState
        icon={BookOpenCheck}
        title="Your syllabus is on its way"
        description="We're still publishing the syllabus for your class. Practice will appear here as soon as it's ready."
      />
    );
  }

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const needsSelection = kind === "PRACTICE" ? chapterIds.length + topicIds.length === 0 : kind === "CHAPTER" ? chapterIds.length !== 1 : false;
  const chosenKind = KINDS.find((k) => k.kind === kind)!;

  async function start() {
    if (!subject) return;
    setStarting(true);
    const res = await fetch("/api/student/practice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        subjectId: subject.subjectId,
        chapterIds: chosenKind.needsChapters ? chapterIds : [],
        topicIds: kind === "PRACTICE" ? topicIds : [],
        // Mastery-driven sets choose their own level per topic.
        difficultyLevel: ["REMEDIAL", "REVISION", "DIAGNOSTIC"].includes(kind) ? null : level,
      }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { attemptId?: string; shortfall?: number; error?: string } | null;
    if (!res?.ok || !body?.attemptId) {
      setStarting(false);
      toast.error(body?.error ?? "Couldn't start. Please try again.");
      return;
    }
    if (body.shortfall) toast.message(`We found ${body.shortfall} fewer questions than planned — the question bank is still growing.`);
    router.push(`/assessment/${body.attemptId}/take`);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={young ? "Let's practise!" : "Practice centre"}
        description={young ? "Pick a subject and a chapter. You'll see if you're right after each question." : "Build a practice set or a test from your syllabus. Every question is reviewed by our teachers."}
      />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-ink">Subject</h2>
        <div className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <button
              key={s.subjectId}
              type="button"
              disabled={!s.syllabusReady}
              aria-pressed={subject?.subjectId === s.subjectId}
              onClick={() => {
                setSubjectId(s.subjectId);
                setChapterIds([]);
                setTopicIds([]);
              }}
              className={cn(
                "min-h-12 rounded-xl border px-4 text-sm font-medium transition-colors disabled:opacity-50",
                subject?.subjectId === s.subjectId ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/40",
              )}
            >
              {s.subjectName}
              {!s.syllabusReady ? " · coming soon" : ""}
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {KINDS.filter((k) => !young || !k.olderOnly).map(({ kind: k, title, blurb, icon: Icon }) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setChapterIds([]);
              setTopicIds([]);
            }}
            className={cn(
              "flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-colors",
              kind === k ? "border-ink bg-white shadow-card" : "border-border bg-white hover:border-ink/40",
            )}
          >
            <Icon className="h-5 w-5 text-ink" aria-hidden />
            <span className="text-sm font-semibold text-ink">{title}</span>
            <span className="text-xs text-muted">{blurb}</span>
          </button>
        ))}
      </section>

      {chosenKind.needsChapters && subject ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink">{kind === "CHAPTER" ? "Choose one chapter" : "Choose chapters or topics"}</h2>
          {available.length === 0 ? (
            <p className="text-sm text-muted">No questions are ready for {subject.subjectName} yet. Check back soon.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {subject.chapters.map((c) => (
                <div key={c.id} className={cn("rounded-2xl border border-border bg-white p-3", c.questionCount === 0 && "opacity-50")}>
                  <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-ink">
                    <input
                      type={kind === "CHAPTER" ? "radio" : "checkbox"}
                      name="chapter"
                      className="h-5 w-5"
                      disabled={c.questionCount === 0}
                      checked={chapterIds.includes(c.id)}
                      onChange={() => setChapterIds(kind === "CHAPTER" ? [c.id] : toggle(chapterIds, c.id))}
                    />
                    {c.name}
                    <span className="ml-auto text-xs font-normal text-muted">{c.questionCount ? `${c.questionCount} questions` : "coming soon"}</span>
                  </label>
                  {kind === "PRACTICE" && c.questionCount > 0 && !chapterIds.includes(c.id) ? (
                    <div className="mt-2 flex flex-wrap gap-2 pl-8">
                      {c.topics
                        .filter((t) => !t.parentTopicId && t.questionCount > 0)
                        .map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            aria-pressed={topicIds.includes(t.id)}
                            onClick={() => setTopicIds(toggle(topicIds, t.id))}
                            className={cn(
                              "rounded-full border px-3 py-1.5 text-xs font-medium",
                              topicIds.includes(t.id) ? "border-ink bg-ink text-white" : "border-border text-muted hover:border-ink/40",
                            )}
                          >
                            {t.name}
                          </button>
                        ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {!young && !["REMEDIAL", "REVISION", "DIAGNOSTIC"].includes(kind) ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink">Difficulty</h2>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip selected={level === null} onClick={() => setLevel(null)}>Just right for me</ChoiceChip>
            {DIFFICULTY_LEVELS.map((d) => (
              <ChoiceChip key={d.level} selected={level === d.level} onClick={() => setLevel(d.level)}>
                {d.label}
              </ChoiceChip>
            ))}
          </div>
        </section>
      ) : null}

      <div>
        <Button size="lg" onClick={start} disabled={starting || needsSelection || !subject?.syllabusReady}>
          {starting ? "Getting your questions…" : young ? "Start!" : "Start"}
        </Button>
      </div>
    </div>
  );
}

function ChoiceChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn("min-h-10 rounded-full border px-4 text-sm", selected ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/40")}
    >
      {children}
    </button>
  );
}
