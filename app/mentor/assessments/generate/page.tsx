"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Wand2 } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { DIFFICULTY_LEVELS } from "@/lib/questionbank/difficulty";
import type { SyllabusTree } from "@/components/curriculum/types";

type Kind = "CHAPTER" | "FULL_SYLLABUS" | "CUSTOM";

/**
 * Mentor: draft a test from a published syllabus with the same deterministic
 * selector students use (reviewed questions only, a recorded reason per
 * question). Lands in the normal builder as a DRAFT to adjust, assign, publish.
 */
export default function GenerateAssessmentPage() {
  const router = useRouter();
  const { data: list } = useApi<{ syllabi: { id: string; label: string; status: string; subject: { id: string } }[] }>("/api/curriculum/syllabi");
  const [syllabusId, setSyllabusId] = useState("");
  const { data: tree } = useApi<SyllabusTree>(syllabusId ? `/api/curriculum/syllabi/${syllabusId}` : null);
  const [kind, setKind] = useState<Kind>("CHAPTER");
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [count, setCount] = useState(15);
  const [level, setLevel] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const published = (list?.syllabi ?? []).filter((s) => s.status === "ACTIVE");
  const invalid = !tree || (kind === "CHAPTER" && chapterIds.length !== 1) || (kind === "CUSTOM" && chapterIds.length === 0);

  async function generate() {
    if (!tree) return;
    setBusy(true);
    const res = await fetch("/api/assessments/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        syllabusId,
        title: title || undefined,
        request: {
          kind,
          subjectId: tree.syllabus.subject.id,
          chapterIds: kind === "FULL_SYLLABUS" ? [] : chapterIds,
          topicIds: [],
          difficultyLevel: level,
          count,
          mode: "FORMAL",
        },
      }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { assessmentId?: string; questionCount?: number; shortfall?: number; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !body?.assessmentId) return toast.error(body?.error ?? "Couldn't generate the test.");
    toast.success(`Draft created with ${body.questionCount} questions${body.shortfall ? ` (${body.shortfall} short — not enough reviewed questions)` : ""}`);
    router.push(`/mentor/assessments/${body.assessmentId}/builder`);
  }

  return (
    <div className="flex flex-col gap-5">
      <Link href="/mentor/assessments" className="flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Assessments
      </Link>
      <PageHeader
        title="Generate from syllabus"
        description="Picks reviewed questions across the chosen chapters with a balanced difficulty mix. You get a draft to adjust, assign and publish."
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Syllabus
          <Select value={syllabusId} onChange={(e) => { setSyllabusId(e.target.value); setChapterIds([]); }}>
            <option value="">{list && !published.length ? "No published syllabi yet" : "Choose…"}</option>
            {published.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </Select>
        </label>

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Test type">
          {(
            [
              ["CHAPTER", "Chapter test"],
              ["CUSTOM", "Several chapters"],
              ["FULL_SYLLABUS", "Full syllabus"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => { setKind(k); setChapterIds([]); }}
              className={cn("min-h-10 rounded-full border px-4 text-sm", kind === k ? "border-ink bg-ink text-white" : "border-border text-ink hover:border-ink/40")}
            >
              {label}
            </button>
          ))}
        </div>

        {tree && kind !== "FULL_SYLLABUS" ? (
          <div className="flex flex-col gap-1.5">
            {tree.chapters.map((c) => (
              <label key={c.id} className="flex min-h-9 items-center gap-2 text-sm text-ink">
                <input
                  type={kind === "CHAPTER" ? "radio" : "checkbox"}
                  name="chapter"
                  checked={chapterIds.includes(c.id)}
                  onChange={() =>
                    setChapterIds(kind === "CHAPTER" ? [c.id] : chapterIds.includes(c.id) ? chapterIds.filter((x) => x !== c.id) : [...chapterIds, c.id])
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Questions
            <Input type="number" min={3} max={50} value={count} onChange={(e) => setCount(Math.max(3, Math.min(50, Number(e.target.value) || 3)))} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Difficulty
            <Select value={level ?? ""} onChange={(e) => setLevel(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Balanced mix for the class</option>
              {DIFFICULTY_LEVELS.map((d) => (
                <option key={d.level} value={d.level}>Around {d.label}</option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Title (optional)
            <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>

        <div>
          <Button onClick={generate} disabled={busy || invalid} className="gap-1.5">
            <Wand2 className="h-4 w-4" aria-hidden /> {busy ? "Generating…" : "Generate draft"}
          </Button>
        </div>
      </div>
    </div>
  );
}
