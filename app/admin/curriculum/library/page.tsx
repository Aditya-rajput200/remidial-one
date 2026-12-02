"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Download, FileUp, Library } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { parseCsv, toCsv } from "@/lib/questionbank/csv";
import { SYLLABUS_CSV_COLUMNS, syllabusCsvToFiles } from "@/lib/curriculum/syllabusFile";
import { CLASS_LEVELS } from "@/lib/curriculum/stage";
import type { CatalogResponse } from "@/components/curriculum/types";

type TopicDoc = string | { name: string; conceptKey?: string; objectives?: string[]; subtopics?: (string | { name: string; objectives?: string[] })[] };
type SyllabusDoc = {
  classLevel: number;
  subject: string;
  subjectName: string;
  boardName: string;
  status: string;
  version: number;
  title?: string;
  chapters: { name: string; topics: TopicDoc[] }[];
};
type ExportResponse = { includesDrafts: boolean; files: { board: string; academicYear: string; syllabi: SyllabusDoc[] }[] };
type Planned = {
  board: string;
  academicYear: string;
  classLevel: number;
  subject: string;
  action: "CREATE" | "REPLACE_DRAFT" | "NEW_VERSION" | "ERROR";
  createsSubject: boolean;
  chapters: number;
  topics: number;
  subtopics: number;
  objectives: number;
  error?: string;
};
type ImportReport = { planned: Planned[]; warnings: string[]; errors: string[]; committed: boolean };

const ACTION_LABEL: Record<Planned["action"], string> = {
  CREATE: "New draft",
  REPLACE_DRAFT: "Replaces draft",
  NEW_VERSION: "New draft version",
  ERROR: "Error",
};

/**
 * The whole curriculum in one place: every syllabus grouped by board → class
 * → subject, each expandable to chapters → topics → subtopics; download as
 * JSON/CSV; bulk import (dry run first, always as drafts).
 */
export default function SyllabusLibraryPage() {
  const perms = usePermissions();
  const canManage = perms.can("curriculum.manage");
  const { data: catalog } = useApi<CatalogResponse>(canManage ? "/api/admin/curriculum" : null);
  const [filters, setFilters] = useState({ boardId: "", classLevel: "", subjectId: "", academicYearId: "" });
  const [includeDrafts, setIncludeDrafts] = useState(true);

  const query = useMemo(() => {
    const p = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    p.set("status", includeDrafts ? "all" : "published");
    return p.toString();
  }, [filters, includeDrafts]);
  const { data, error } = useApi<ExportResponse>(`/api/curriculum/export?${query}`, { keepPreviousData: true });

  if (perms.loaded && !canManage) {
    return <EmptyState icon={Library} title="No access" description="The syllabus library is for the curriculum team (curriculum.manage)." />;
  }

  const set = (k: keyof typeof filters) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const total = data?.files.reduce((n, f) => n + f.syllabi.length, 0) ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/curriculum" className="flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Curriculum
      </Link>
      <PageHeader
        title="Syllabus library"
        description="Every syllabus by board and class, with subjects, chapters and topics. Download it, or import many at once (imports always arrive as drafts)."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary-outline" size="sm" className="gap-1.5" onClick={() => download(`/api/curriculum/export?${query}&format=csv`)}>
              <Download className="h-4 w-4" aria-hidden /> CSV
            </Button>
            <Button variant="secondary-outline" size="sm" className="gap-1.5" onClick={() => download(`/api/curriculum/export?${query}&format=json&download=1`)}>
              <Download className="h-4 w-4" aria-hidden /> JSON
            </Button>
          </div>
        }
      />

      <ImportPanel onImported={() => invalidateApi("/api/curriculum/export")} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Select aria-label="Board" value={filters.boardId} onChange={set("boardId")}>
          <option value="">All boards</option>
          {catalog?.boards.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
        <Select aria-label="Class" value={filters.classLevel} onChange={set("classLevel")}>
          <option value="">All classes</option>
          {CLASS_LEVELS.map((c) => (
            <option key={c} value={c}>Class {c}</option>
          ))}
        </Select>
        <Select aria-label="Subject" value={filters.subjectId} onChange={set("subjectId")}>
          <option value="">All subjects</option>
          {catalog?.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </Select>
        <Select aria-label="Academic year" value={filters.academicYearId} onChange={set("academicYearId")}>
          <option value="">All years</option>
          {catalog?.academicYears.map((y) => (
            <option key={y.id} value={y.id}>{y.label}</option>
          ))}
        </Select>
        <label className="flex min-h-12 items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={includeDrafts} onChange={(e) => setIncludeDrafts(e.target.checked)} /> Include drafts
        </label>
      </div>

      {error ? (
        <p className="text-sm text-muted">{error}</p>
      ) : !data ? (
        <SkeletonList rows={5} />
      ) : total === 0 ? (
        <EmptyState icon={Library} title="No syllabi match" description="Import a file above, or create one under Curriculum → Syllabi." />
      ) : (
        <div className="flex flex-col gap-6">
          {data.files.map((f) => (
            <BoardSection key={`${f.board}-${f.academicYear}`} file={f} />
          ))}
        </div>
      )}
    </div>
  );
}

function download(url: string) {
  Object.assign(document.createElement("a"), { href: url, download: "" }).click();
}

function BoardSection({ file }: { file: ExportResponse["files"][number] }) {
  const byClass = new Map<number, SyllabusDoc[]>();
  for (const s of file.syllabi) byClass.set(s.classLevel, [...(byClass.get(s.classLevel) ?? []), s]);
  const boardName = file.syllabi[0]?.boardName ?? file.board;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-ink">
        {boardName} <span className="text-sm font-normal text-muted">· {file.academicYear} · {file.syllabi.length} syllabi</span>
      </h2>
      {[...byClass.entries()]
        .sort(([a], [b]) => a - b)
        .map(([classLevel, syllabi]) => (
          <div key={classLevel} className="rounded-2xl border border-border bg-white p-4">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Class {classLevel}</h3>
            <div className="flex flex-col gap-2">
              {syllabi
                .sort((a, b) => a.subjectName.localeCompare(b.subjectName))
                .map((s) => (
                  <SubjectTree key={s.subject} syllabus={s} />
                ))}
            </div>
          </div>
        ))}
    </section>
  );
}

function SubjectTree({ syllabus: s }: { syllabus: SyllabusDoc }) {
  const [open, setOpen] = useState(false);
  const topicCount = s.chapters.reduce((n, c) => n + c.topics.length, 0);
  return (
    <div className="rounded-xl border border-border">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 p-3 text-left hover:bg-surface">
        <ChevronRight className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
        <span className="font-medium text-ink">{s.subjectName}</span>
        <Badge tone={s.status === "ACTIVE" ? "lime" : "outline"}>{s.status === "ACTIVE" ? "Published" : "Draft"}</Badge>
        <span className="ml-auto text-xs text-muted">
          v{s.version} · {s.chapters.length} chapters · {topicCount} topics
        </span>
      </button>
      {open ? (
        <ol className="flex flex-col gap-3 border-t border-border p-3 text-sm">
          {s.chapters.map((c, ci) => (
            <li key={ci}>
              <p className="font-medium text-ink">
                {ci + 1}. {c.name}
              </p>
              <ul className="mt-1 flex flex-col gap-0.5 pl-5 text-muted">
                {c.topics.map((t, ti) => {
                  const topic = typeof t === "string" ? { name: t } : t;
                  return (
                    <li key={ti}>
                      • {topic.name}
                      {"subtopics" in topic && topic.subtopics?.length ? (
                        <ul className="pl-4 text-xs">
                          {topic.subtopics.map((st, si) => (
                            <li key={si}>– {typeof st === "string" ? st : st.name}</li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function ImportPanel({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<{ files?: unknown[]; csv?: string } | null>(null);
  const [fileName, setFileName] = useState("");
  const [createSubjects, setCreateSubjects] = useState(true);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(commit: boolean) {
    if (!payload) return;
    setBusy(true);
    const res = await fetch("/api/admin/curriculum/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, commit, createSubjects }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as (ImportReport & { error?: string }) | null;
    setBusy(false);
    if (!res?.ok || !body) return toast.error(body?.error ?? "Import failed.");
    setReport(body);
    if (commit && body.committed) {
      toast.success(`Imported ${body.planned.length} syllabi as drafts`);
      onImported();
    }
  }

  async function onFile(file: File) {
    setReport(null);
    setFileName(file.name);
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".csv")) {
      const { errors } = syllabusCsvToFiles(parseCsv(text));
      if (errors.length) toast.error(errors[0]);
      setPayload({ csv: text });
      return;
    }
    try {
      const json = JSON.parse(text) as unknown;
      const files = Array.isArray(json) ? json : (json as { files?: unknown[] }).files ?? [json];
      setPayload({ files });
    } catch {
      toast.error("That isn't valid JSON.");
      setPayload(null);
    }
  }

  function template() {
    const rows = [
      [...SYLLABUS_CSV_COLUMNS],
      ["CBSE", "6", "mathematics", "2026-27", "Patterns in Mathematics", "Number patterns", "Triangular numbers", "Recognise and extend number patterns", ""],
      ["CBSE", "6", "mathematics", "2026-27", "Patterns in Mathematics", "Visualising number sequences", "", "", ""],
      ["CBSE", "6", "mathematics", "2026-27", "Lines and Angles", "Points, lines and rays", "", "", ""],
    ];
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "syllabus-import-template.csv" }).click();
    URL.revokeObjectURL(url);
  }

  if (!open) {
    return (
      <Button variant="secondary-outline" className="w-fit gap-1.5" onClick={() => setOpen(true)}>
        <FileUp className="h-4 w-4" aria-hidden /> Import syllabi
      </Button>
    );
  }

  const errors = report?.planned.filter((p) => p.action === "ERROR") ?? [];
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-strong px-4 py-3 text-sm text-ink hover:bg-surface">
          <FileUp className="h-4 w-4" aria-hidden /> {fileName || "Choose a .json or .csv file"}
          <input type="file" accept=".json,.csv,application/json,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={createSubjects} onChange={(e) => setCreateSubjects(e.target.checked)} /> Create missing subjects (Science, Hindi, EVS…)
        </label>
        <button type="button" onClick={template} className="text-xs font-medium text-ink underline">
          CSV template
        </button>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary-outline" disabled={!payload || busy} onClick={() => send(false)}>
          {busy && !report ? "Checking…" : "Check (dry run)"}
        </Button>
        <Button size="sm" disabled={!report || report.committed || busy || errors.length > 0 || report.errors.length > 0} onClick={() => send(true)}>
          {report?.committed ? "Imported" : `Import ${report?.planned.length ?? ""} as drafts`}
        </Button>
      </div>
      {report ? (
        <div className="flex flex-col gap-2 text-sm">
          {report.errors.map((e, i) => (
            <p key={i} className="text-error">{e}</p>
          ))}
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="p-2">Board</th>
                  <th className="p-2">Class</th>
                  <th className="p-2">Subject</th>
                  <th className="p-2">Action</th>
                  <th className="p-2">Chapters</th>
                  <th className="p-2">Topics</th>
                  <th className="p-2">Subtopics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.planned.map((p, i) => (
                  <tr key={i}>
                    <td className="p-2">{p.board} {p.academicYear}</td>
                    <td className="p-2">{p.classLevel}</td>
                    <td className="p-2">
                      {p.subject}
                      {p.createsSubject ? <span className="text-xs text-muted"> (new subject)</span> : null}
                    </td>
                    <td className={cn("p-2", p.action === "ERROR" && "text-error")}>{p.action === "ERROR" ? p.error : ACTION_LABEL[p.action]}</td>
                    <td className="p-2">{p.chapters}</td>
                    <td className="p-2">{p.topics}</td>
                    <td className="p-2">{p.subtopics}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.warnings.length ? (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer">{report.warnings.length} note(s)</summary>
              <ul className="mt-1 list-disc pl-5">
                {report.warnings.slice(0, 50).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
