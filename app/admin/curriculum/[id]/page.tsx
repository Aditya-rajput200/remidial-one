"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import {
  ArchiveX,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Copy,
  Link2,
  Pencil,
  Plus,
  Rocket,
  Trash2,
  X,
} from "lucide-react";
import { useApi, useDebouncedValue, invalidateApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";
import { confirmToast, fetchWithToast } from "@/lib/toast";
import {
  COGNITIVE_LABEL,
  SYLLABUS_STATUS_LABEL,
  SYLLABUS_STATUS_TONE,
  type CatalogResponse,
  type ChapterNode,
  type SyllabusTree,
  type TopicNode,
} from "@/components/curriculum/types";

type OpFn = (body: Record<string, unknown>, success?: string) => Promise<boolean>;
type Mode = { canEdit: boolean; canDelete: boolean };

export default function SyllabusEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const url = `/api/admin/curriculum/syllabi/${id}`;
  const { data, error, refresh } = useApi<SyllabusTree>(url);

  const op: OpFn = useCallback(
    async (body, success) => {
      const res = await fetchWithToast(
        `${url}/ops`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        { error: "That change couldn't be saved", success },
      );
      if (res) await refresh();
      return Boolean(res);
    },
    [url, refresh],
  );

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <p className="rounded-2xl border border-border bg-white p-4 text-sm text-muted">{error}</p>
      </div>
    );
  }
  if (!data) return <SkeletonTable rows={6} cols={2} />;

  const { syllabus, chapters } = data;
  const mode: Mode = { canEdit: syllabus.status !== "ARCHIVED", canDelete: syllabus.status === "DRAFT" };
  const topicCount = chapters.reduce((n, c) => n + c.topics.reduce((m, t) => m + 1 + (t.subtopics?.length ?? 0), 0), 0);

  async function lifecycle(action: "publish" | "archive") {
    const ok = await confirmToast(action === "publish" ? "Publish this syllabus?" : "Archive this syllabus?", {
      description:
        action === "publish"
          ? "Students on this board, class and year will learn and be tested against it. Any previously published version is archived. After publishing, items can be added or renamed but not deleted."
          : "It becomes read-only. Students lose this syllabus from their scope if it was the published version.",
      confirmLabel: action === "publish" ? "Publish" : "Archive",
      destructive: action === "archive",
    });
    if (!ok) return;
    const res = await fetchWithToast(`${url}/${action}`, { method: "POST" }, {
      error: `Could not ${action} the syllabus`,
      success: action === "publish" ? "Syllabus published" : "Syllabus archived",
    });
    if (res) {
      invalidateApi("/api/admin/curriculum/syllabi");
      await refresh();
    }
  }

  async function remove() {
    const ok = await confirmToast("Delete this draft?", {
      description: "Its chapters, topics and objectives are deleted too. This can't be undone.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetchWithToast(url, { method: "DELETE" }, { error: "Could not delete the draft", success: "Draft deleted" });
    if (res) {
      invalidateApi("/api/admin/curriculum/syllabi");
      router.push("/admin/curriculum");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <BackLink />
      <PageHeader
        title={`Class ${syllabus.classLevel} · ${syllabus.subject.name}`}
        description={`${syllabus.board.name} · ${syllabus.academicYear.label} · version ${syllabus.version}${syllabus.title ? ` · ${syllabus.title}` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SYLLABUS_STATUS_TONE[syllabus.status]}>{SYLLABUS_STATUS_LABEL[syllabus.status]}</Badge>
            {syllabus.status === "DRAFT" ? (
              <Button size="sm" onClick={() => lifecycle("publish")}>
                <Rocket className="h-4 w-4" aria-hidden /> Publish
              </Button>
            ) : null}
            <CloneButton syllabusId={syllabus.id} currentYearId={syllabus.academicYear.id} />
            {syllabus.status !== "ARCHIVED" ? (
              <Button size="sm" variant="ghost" onClick={() => lifecycle("archive")}>
                <ArchiveX className="h-4 w-4" aria-hidden /> Archive
              </Button>
            ) : null}
            {syllabus.status === "DRAFT" ? (
              <Button size="sm" variant="ghost" onClick={remove} aria-label="Delete draft">
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            ) : null}
          </div>
        }
      />

      <StatusNote status={syllabus.status} chapterCount={chapters.length} topicCount={topicCount} />

      <div className="flex flex-col gap-3">
        {chapters.map((chapter, index) => (
          <ChapterCard
            key={chapter.id}
            chapter={chapter}
            first={index === 0}
            last={index === chapters.length - 1}
            mode={mode}
            op={op}
            boardId={syllabus.board.id}
            subjectId={syllabus.subject.id}
            syllabusId={syllabus.id}
          />
        ))}
        {mode.canEdit ? (
          <QuickAdd placeholder="New chapter name, e.g. Fractions" label="Add chapter" onAdd={(name) => op({ op: "addChapter", name }, "Chapter added")} />
        ) : null}
        {chapters.length === 0 && !mode.canEdit ? <p className="text-sm text-muted">This syllabus has no chapters.</p> : null}
      </div>

      {mode.canEdit && data.adoptableChapters?.length ? <AdoptLegacy chapters={data.adoptableChapters} op={op} /> : null}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/admin/curriculum" className="flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
      <ArrowLeft className="h-4 w-4" aria-hidden /> All syllabi
    </Link>
  );
}

function StatusNote({ status, chapterCount, topicCount }: { status: string; chapterCount: number; topicCount: number }) {
  const text =
    status === "DRAFT"
      ? `Draft — invisible to students. ${chapterCount} chapter${chapterCount === 1 ? "" : "s"}, ${topicCount} topic${topicCount === 1 ? "" : "s"}. Publish when ready (needs at least one chapter with a topic).`
      : status === "ACTIVE"
        ? "Published — students are learning against this. You can add and rename items; to delete or restructure, clone it into a new draft version and publish that."
        : "Archived — read-only history. Clone it to start a new version.";
  return <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">{text}</p>;
}

// ---------------------------------------------------------------------------

function ChapterCard({
  chapter,
  first,
  last,
  mode,
  op,
  boardId,
  subjectId,
  syllabusId,
}: {
  chapter: ChapterNode;
  first: boolean;
  last: boolean;
  mode: Mode;
  op: OpFn;
  boardId: string;
  subjectId: string;
  syllabusId: string;
}) {
  const [open, setOpen] = useState(true);

  return (
    <section className="rounded-2xl border border-border bg-white">
      <header className="flex items-center gap-2 p-3 sm:p-4">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Collapse chapter" : "Expand chapter"} className="rounded-lg p-1 hover:bg-surface">
          <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} aria-hidden />
        </button>
        <InlineName
          value={chapter.name}
          canEdit={mode.canEdit}
          className="text-base font-semibold"
          onSave={(name) => op({ op: "updateChapter", chapterId: chapter.id, name }, "Chapter renamed")}
        />
        <span className="ml-auto hidden text-xs text-muted sm:inline">
          {chapter.topics.length} topic{chapter.topics.length === 1 ? "" : "s"}
          {chapter.questionCount ? ` · ${chapter.questionCount} questions` : ""}
        </span>
        {mode.canEdit ? (
          <RowActions
            onUp={first ? undefined : () => op({ op: "moveChapter", chapterId: chapter.id, direction: "up" })}
            onDown={last ? undefined : () => op({ op: "moveChapter", chapterId: chapter.id, direction: "down" })}
            onDelete={
              mode.canDelete
                ? async () => {
                    if (await confirmToast(`Delete chapter “${chapter.name}”?`, { description: "Its topics and objectives are deleted too.", confirmLabel: "Delete", destructive: true }))
                      await op({ op: "deleteChapter", chapterId: chapter.id }, "Chapter deleted");
                  }
                : undefined
            }
          />
        ) : null}
      </header>

      {open ? (
        <div className="flex flex-col gap-2 border-t border-border p-3 sm:p-4">
          {chapter.topics.map((topic, index) => (
            <TopicRow
              key={topic.id}
              topic={topic}
              chapterId={chapter.id}
              first={index === 0}
              last={index === chapter.topics.length - 1}
              mode={mode}
              op={op}
              search={{ boardId, subjectId, syllabusId }}
            />
          ))}
          {chapter.topics.length === 0 ? <p className="text-sm text-muted">No topics yet.</p> : null}
          {mode.canEdit ? (
            <QuickAdd placeholder="New topic" label="Add topic" onAdd={(name) => op({ op: "addTopic", chapterId: chapter.id, name }, "Topic added")} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function TopicRow({
  topic,
  chapterId,
  first,
  last,
  mode,
  op,
  search,
  isSubtopic = false,
}: {
  topic: TopicNode;
  chapterId: string;
  first: boolean;
  last: boolean;
  mode: Mode;
  op: OpFn;
  search: { boardId: string; subjectId: string; syllabusId: string };
  isSubtopic?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const subtopics = topic.subtopics ?? [];

  return (
    <div className={cn("rounded-xl border border-border", isSubtopic ? "bg-white" : "bg-surface/50")}>
      <div className="flex items-center gap-2 p-2.5">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Collapse topic" : "Expand topic"} className="rounded-lg p-1 hover:bg-white">
          <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} aria-hidden />
        </button>
        <InlineName
          value={topic.name}
          canEdit={mode.canEdit}
          className="text-sm font-medium"
          onSave={(name) => op({ op: "updateTopic", topicId: topic.id, name }, "Topic renamed")}
        />
        <div className="ml-auto hidden items-center gap-1.5 sm:flex">
          {topic.conceptKey ? <Chip>{topic.conceptKey}</Chip> : null}
          <Chip>{topic.objectives.length} LO</Chip>
          {topic.prerequisites.length ? <Chip>{topic.prerequisites.length} prereq</Chip> : null}
          {!isSubtopic && subtopics.length ? <Chip>{subtopics.length} sub</Chip> : null}
        </div>
        {mode.canEdit ? (
          <RowActions
            onUp={first ? undefined : () => op({ op: "moveTopic", topicId: topic.id, direction: "up" })}
            onDown={last ? undefined : () => op({ op: "moveTopic", topicId: topic.id, direction: "down" })}
            onDelete={
              mode.canDelete
                ? async () => {
                    if (await confirmToast(`Delete “${topic.name}”?`, { description: "Its subtopics, objectives and misconceptions are deleted too.", confirmLabel: "Delete", destructive: true }))
                      await op({ op: "deleteTopic", topicId: topic.id }, "Topic deleted");
                  }
                : undefined
            }
          />
        ) : null}
      </div>

      {open ? (
        <div className="flex flex-col gap-4 border-t border-border bg-white p-3 sm:p-4">
          <ConceptKeyField topic={topic} canEdit={mode.canEdit} op={op} />
          <ObjectivesSection topic={topic} mode={mode} op={op} />
          <MisconceptionsSection topic={topic} mode={mode} op={op} />
          <PrerequisitesSection topic={topic} canEdit={mode.canEdit} op={op} search={search} />

          {!isSubtopic ? (
            <Section title="Subtopics">
              <div className="flex flex-col gap-2">
                {subtopics.map((sub, index) => (
                  <TopicRow
                    key={sub.id}
                    topic={sub}
                    chapterId={chapterId}
                    first={index === 0}
                    last={index === subtopics.length - 1}
                    mode={mode}
                    op={op}
                    search={search}
                    isSubtopic
                  />
                ))}
                {mode.canEdit ? (
                  <QuickAdd
                    placeholder="New subtopic"
                    label="Add subtopic"
                    onAdd={(name) => op({ op: "addTopic", chapterId, parentTopicId: topic.id, name }, "Subtopic added")}
                  />
                ) : subtopics.length === 0 ? (
                  <p className="text-sm text-muted">None.</p>
                ) : null}
              </div>
            </Section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ConceptKeyField({ topic, canEdit, op }: { topic: TopicNode; canEdit: boolean; op: OpFn }) {
  const [value, setValue] = useState(topic.conceptKey ?? "");
  const dirty = value.trim() !== (topic.conceptKey ?? "");
  return (
    <Section
      title="Concept key"
      hint="Links equivalent topics across boards, e.g. math.fractions.equivalent. Leave empty if unsure."
    >
      <div className="flex gap-2">
        <Input value={value} onChange={(e) => setValue(e.target.value)} disabled={!canEdit} placeholder="subject.topic.concept" className="h-10" />
        {canEdit && dirty ? (
          <Button size="sm" onClick={() => op({ op: "updateTopic", topicId: topic.id, conceptKey: value.trim() || null }, "Concept key saved")}>
            Save
          </Button>
        ) : null}
      </div>
    </Section>
  );
}

function ObjectivesSection({ topic, mode, op }: { topic: TopicNode; mode: Mode; op: OpFn }) {
  const [statement, setStatement] = useState("");
  const [level, setLevel] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!statement.trim()) return;
    if (await op({ op: "addObjective", topicId: topic.id, statement: statement.trim(), cognitiveLevel: level || null }, "Objective added")) {
      setStatement("");
      setLevel("");
    }
  }

  return (
    <Section title="Learning objectives" hint="What a student should be able to do. Questions will be linked to these.">
      <ul className="flex flex-col gap-1.5">
        {topic.objectives.map((o) => (
          <li key={o.id} className="flex items-start gap-2 text-sm">
            <span className="mt-0.5 shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-xs font-semibold text-muted">{o.code}</span>
            <span className="flex-1 text-ink">
              {o.statement}
              {o.cognitiveLevel ? <span className="ml-2 text-xs text-muted">({COGNITIVE_LABEL[o.cognitiveLevel] ?? o.cognitiveLevel})</span> : null}
            </span>
            {mode.canDelete ? (
              <IconButton label="Delete objective" onClick={() => op({ op: "deleteObjective", objectiveId: o.id }, "Objective deleted")}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </IconButton>
            ) : null}
          </li>
        ))}
        {topic.objectives.length === 0 ? <li className="text-sm text-muted">None yet.</li> : null}
      </ul>
      {mode.canEdit ? (
        <form onSubmit={add} className="mt-2 grid gap-2 sm:grid-cols-[1fr_170px_auto]">
          <Input className="h-10" placeholder="e.g. Identify equivalent fractions using a number line" value={statement} onChange={(e) => setStatement(e.target.value)} maxLength={500} />
          <Select className="h-10" aria-label="Cognitive level" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Cognitive level…</option>
            <option value="REMEMBER">Recall</option>
            <option value="UNDERSTAND">Understanding</option>
            <option value="APPLY">Application</option>
            <option value="ANALYZE">Analysis</option>
            <option value="EVALUATE">HOTS</option>
          </Select>
          <Button size="sm" type="submit" variant="secondary-outline"><Plus className="h-4 w-4" aria-hidden /> Add</Button>
        </form>
      ) : null}
    </Section>
  );
}

function MisconceptionsSection({ topic, mode, op }: { topic: TopicNode; mode: Mode; op: OpFn }) {
  const [description, setDescription] = useState("");
  const items = topic.misconceptions ?? [];

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!description.trim()) return;
    if (await op({ op: "addMisconception", topicId: topic.id, description: description.trim() }, "Misconception added")) setDescription("");
  }

  return (
    <Section title="Common misconceptions" hint="Wrong ideas students often have. Wrong answer options will be tagged with these.">
      <ul className="flex flex-col gap-1.5">
        {items.map((m) => (
          <li key={m.id} className="flex items-start gap-2 text-sm">
            <span className="mt-0.5 shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-xs font-semibold text-muted">{m.code}</span>
            <span className="flex-1 text-ink">{m.description}</span>
            {mode.canDelete ? (
              <IconButton label="Delete misconception" onClick={() => op({ op: "deleteMisconception", misconceptionId: m.id }, "Misconception deleted")}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </IconButton>
            ) : null}
          </li>
        ))}
        {items.length === 0 ? <li className="text-sm text-muted">None yet.</li> : null}
      </ul>
      {mode.canEdit ? (
        <form onSubmit={add} className="mt-2 flex gap-2">
          <Input className="h-10" placeholder="e.g. Thinks a larger denominator means a larger fraction" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
          <Button size="sm" type="submit" variant="secondary-outline"><Plus className="h-4 w-4" aria-hidden /> Add</Button>
        </form>
      ) : null}
    </Section>
  );
}

function PrerequisitesSection({
  topic,
  canEdit,
  op,
  search,
}: {
  topic: TopicNode;
  canEdit: boolean;
  op: OpFn;
  search: { boardId: string; subjectId: string; syllabusId: string };
}) {
  const [q, setQ] = useState("");
  const [sameBoardOnly, setSameBoardOnly] = useState(true);
  const debounced = useDebouncedValue(q.trim(), 300);
  const params = new URLSearchParams({ q: debounced, subjectId: search.subjectId, ...(sameBoardOnly ? { boardId: search.boardId } : {}) });
  const { data } = useApi<{ topics: { id: string; name: string; chapterName: string; syllabusLabel: string | null }[] }>(
    canEdit && debounced.length >= 2 ? `/api/admin/curriculum/topics/search?${params}` : null,
    { keepPreviousData: true },
  );
  const existing = new Set(topic.prerequisites.map((p) => p.id));
  const results = (data?.topics ?? []).filter((t) => t.id !== topic.id && !existing.has(t.id));

  return (
    <Section title="Prerequisites" hint="Topics a student should understand first — often from a lower class. Remedial practice uses these.">
      <ul className="flex flex-col gap-1.5">
        {topic.prerequisites.map((p) => (
          <li key={p.id} className="flex items-start gap-2 text-sm">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
            <span className="flex-1">
              <span className="text-ink">{p.name}</span>
              <span className="block text-xs text-muted">{p.chapterName}{p.syllabusLabel ? ` · ${p.syllabusLabel}` : ""}</span>
            </span>
            {canEdit ? (
              <IconButton label="Remove prerequisite" onClick={() => op({ op: "removePrerequisite", topicId: topic.id, prerequisiteTopicId: p.id }, "Prerequisite removed")}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </IconButton>
            ) : null}
          </li>
        ))}
        {topic.prerequisites.length === 0 ? <li className="text-sm text-muted">None.</li> : null}
      </ul>
      {canEdit ? (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input className="h-10" placeholder="Search topics in this subject (type 2+ letters)" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={sameBoardOnly} onChange={(e) => setSameBoardOnly(e.target.checked)} /> Same board only
            </label>
          </div>
          {debounced.length >= 2 ? (
            <ul className="flex max-h-56 flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {results.map((t) => (
                <li key={t.id}>
                  <button
                    className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-surface"
                    onClick={async () => {
                      if (await op({ op: "addPrerequisite", topicId: topic.id, prerequisiteTopicId: t.id }, "Prerequisite added")) setQ("");
                    }}
                  >
                    <span className="text-ink">{t.name}</span>
                    <span className="text-xs text-muted">{t.chapterName}{t.syllabusLabel ? ` · ${t.syllabusLabel}` : ""}</span>
                  </button>
                </li>
              ))}
              {data && results.length === 0 ? <li className="px-3 py-2 text-sm text-muted">No matching topics.</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}

function AdoptLegacy({ chapters, op }: { chapters: NonNullable<SyllabusTree["adoptableChapters"]>; op: OpFn }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="rounded-2xl border border-dashed border-border-strong bg-white p-4">
      <h2 className="text-sm font-semibold text-ink">Unassigned chapters for this subject</h2>
      <p className="mt-1 text-xs text-muted">
        These come from the original, class-less catalog. Adopting one moves it (with its topics and questions) into this
        syllabus; it then no longer appears in the mentor test builder’s general chapter list.
      </p>
      <ul className="mt-3 flex flex-col gap-1.5">
        {chapters.map((c) => (
          <li key={c.id}>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
              <span className="text-ink">{c.name}</span>
              <span className="text-xs text-muted">{c._count.topics} topics · {c._count.questions} questions</span>
            </label>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant="secondary-outline"
        className="mt-3"
        disabled={selected.size === 0}
        onClick={async () => {
          if (await op({ op: "adoptLegacyChapters", chapterIds: [...selected] }, "Chapters adopted")) setSelected(new Set());
        }}
      >
        Adopt {selected.size || ""} selected
      </Button>
    </section>
  );
}

function CloneButton({ syllabusId, currentYearId }: { syllabusId: string; currentYearId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [yearId, setYearId] = useState(currentYearId);
  const { data } = useApi<CatalogResponse>(open ? "/api/admin/curriculum" : null);
  const [busy, setBusy] = useState(false);

  async function clone() {
    setBusy(true);
    const res = await fetchWithToast(
      `/api/admin/curriculum/syllabi/${syllabusId}/clone`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(yearId === currentYearId ? {} : { academicYearId: yearId }),
      },
      { error: "Could not clone the syllabus", success: "Draft copy created" },
    );
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/curriculum/syllabi");
      router.push(`/admin/curriculum/${((await res.json()) as { syllabus: { id: string } }).syllabus.id}`);
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="secondary-outline" onClick={() => setOpen(true)}>
        <Copy className="h-4 w-4" aria-hidden /> Clone
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Select aria-label="Clone into year" className="h-10 w-40" value={yearId} onChange={(e) => setYearId(e.target.value)}>
        {(data?.academicYears ?? []).map((y) => (
          <option key={y.id} value={y.id}>{y.id === currentYearId ? `${y.label} (new version)` : y.label}</option>
        ))}
      </Select>
      <Button size="sm" onClick={clone} disabled={busy || !data}>{busy ? "Cloning…" : "Clone"}</Button>
      <IconButton label="Cancel clone" onClick={() => setOpen(false)}>
        <X className="h-4 w-4" aria-hidden />
      </IconButton>
    </div>
  );
}

// --- small building blocks ----------------------------------------------------

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {hint ? <p className="mb-2 text-xs text-muted-2">{hint}</p> : null}
      {children}
    </div>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-border bg-white px-2 py-0.5 text-[11px] text-muted">{children}</span>;
}

function IconButton({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={!onClick} className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink disabled:opacity-30">
      {children}
    </button>
  );
}

function RowActions({ onUp, onDown, onDelete }: { onUp?: () => void; onDown?: () => void; onDelete?: () => void }) {
  return (
    <div className="flex shrink-0 items-center">
      <IconButton label="Move up" onClick={onUp}><ArrowUp className="h-4 w-4" aria-hidden /></IconButton>
      <IconButton label="Move down" onClick={onDown}><ArrowDown className="h-4 w-4" aria-hidden /></IconButton>
      {onDelete ? <IconButton label="Delete" onClick={onDelete}><Trash2 className="h-4 w-4" aria-hidden /></IconButton> : null}
    </div>
  );
}

function InlineName({ value, canEdit, onSave, className }: { value: string; canEdit: boolean; onSave: (v: string) => Promise<boolean>; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <span className={cn("flex min-w-0 items-center gap-1.5 text-ink", className)}>
        <span className="truncate">{value}</span>
        {canEdit ? (
          <button type="button" aria-label="Rename" onClick={() => { setDraft(value); setEditing(true); }} className="rounded p-1 text-muted hover:text-ink">
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </span>
    );
  }
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = draft.trim();
        if (next && next !== value && !(await onSave(next))) return;
        setEditing(false);
      }}
    >
      <Input autoFocus className="h-9" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={160} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} />
      <Button size="sm" type="submit">Save</Button>
    </form>
  );
}

function QuickAdd({ placeholder, label, onAdd }: { placeholder: string; label: string; onAdd: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        const ok = await onAdd(name.trim());
        setBusy(false);
        if (ok) setName("");
      }}
    >
      <Input className="h-10" placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} maxLength={160} />
      <Button size="sm" type="submit" variant="secondary-outline" disabled={busy}>
        <Plus className="h-4 w-4" aria-hidden /> {label}
      </Button>
    </form>
  );
}
