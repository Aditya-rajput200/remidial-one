"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Landmark, Library, Plus } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { cn } from "@/lib/cn";
import { fetchWithToast } from "@/lib/toast";
import { CLASS_LEVELS } from "@/lib/curriculum/stage";
import {
  SYLLABUS_STATUS_LABEL,
  SYLLABUS_STATUS_TONE,
  type CatalogResponse,
  type SyllabusRow,
} from "@/components/curriculum/types";

type Tab = "syllabi" | "boards" | "years";

export default function AdminCurriculumPage() {
  const perms = usePermissions();
  const canManage = perms.can("curriculum.manage");
  const [tab, setTab] = useState<Tab>("syllabi");
  const catalog = useApi<CatalogResponse>(canManage ? "/api/admin/curriculum" : null);

  if (perms.loaded && !canManage) {
    return (
      <EmptyState
        icon={Library}
        title="No access"
        description="Curriculum is managed by the content team. Ask a Super Admin to grant you “curriculum.manage” if you need it."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Curriculum"
        description="Boards, academic years and class-wise syllabi (Classes 3–12). Students are only ever tested on their published syllabus."
        action={
          <Button href="/admin/curriculum/library" variant="secondary-outline" className="gap-1.5">
            <Library className="h-4 w-4" aria-hidden /> Syllabus library · import / download
          </Button>
        }
      />

      <div role="tablist" className="flex gap-1 rounded-2xl border border-border bg-white p-1 text-sm font-medium sm:w-fit">
        {(
          [
            ["syllabi", "Syllabi", Library],
            ["boards", "Boards", Landmark],
            ["years", "Academic years", CalendarDays],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 transition-colors sm:flex-none",
              tab === key ? "bg-ink text-white" : "text-muted hover:bg-surface",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {catalog.error ? (
        <p className="rounded-2xl border border-border bg-white p-4 text-sm text-muted">{catalog.error}</p>
      ) : !catalog.data ? (
        <SkeletonTable rows={5} cols={4} />
      ) : tab === "syllabi" ? (
        <SyllabiTab catalog={catalog.data} />
      ) : tab === "boards" ? (
        <BoardsTab catalog={catalog.data} />
      ) : (
        <YearsTab catalog={catalog.data} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function SyllabiTab({ catalog }: { catalog: CatalogResponse }) {
  const router = useRouter();
  const currentYear = catalog.academicYears.find((y) => y.isCurrent) ?? catalog.academicYears[0];
  const [filters, setFilters] = useState({ boardId: "", classLevel: "", subjectId: "", academicYearId: currentYear?.id ?? "", status: "" });
  const [creating, setCreating] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    return `/api/admin/curriculum/syllabi?${params}`;
  }, [filters]);
  const { data } = useApi<{ syllabi: SyllabusRow[] }>(query, { keepPreviousData: true });

  const activeBoards = catalog.boards.filter((b) => b.isActive);
  const setFilter = (key: keyof typeof filters) => (e: { target: { value: string } }) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Select aria-label="Board" value={filters.boardId} onChange={setFilter("boardId")}>
          <option value="">All boards</option>
          {catalog.boards.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
        <Select aria-label="Class" value={filters.classLevel} onChange={setFilter("classLevel")}>
          <option value="">All classes</option>
          {CLASS_LEVELS.map((c) => (
            <option key={c} value={c}>Class {c}</option>
          ))}
        </Select>
        <Select aria-label="Subject" value={filters.subjectId} onChange={setFilter("subjectId")}>
          <option value="">All subjects</option>
          {catalog.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </Select>
        <Select aria-label="Academic year" value={filters.academicYearId} onChange={setFilter("academicYearId")}>
          <option value="">All years</option>
          {catalog.academicYears.map((y) => (
            <option key={y.id} value={y.id}>{y.label}{y.isCurrent ? " (current)" : ""}</option>
          ))}
        </Select>
        <Select aria-label="Status" value={filters.status} onChange={setFilter("status")}>
          <option value="">Any status</option>
          <option value="DRAFT">Draft</option>
          <option value="ACTIVE">Published</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Button onClick={() => setCreating((v) => !v)} disabled={!activeBoards.length || !catalog.academicYears.length}>
          <Plus className="h-4 w-4" aria-hidden /> New syllabus
        </Button>
      </div>

      {creating ? (
        <CreateSyllabusForm
          catalog={catalog}
          defaults={filters}
          onCancel={() => setCreating(false)}
          onCreated={(id) => {
            invalidateApi("/api/admin/curriculum/syllabi");
            router.push(`/admin/curriculum/${id}`);
          }}
        />
      ) : null}

      {!data ? (
        <SkeletonTable rows={4} cols={3} />
      ) : data.syllabi.length === 0 ? (
        <EmptyState
          icon={Library}
          title="No syllabi match"
          description={
            !activeBoards.length || !catalog.academicYears.length
              ? "Add a board and an academic year first (run the database seed to get CBSE, CISCE and 2026-27)."
              : "Create a syllabus for a board, class, subject and year, add its chapters and topics, then publish it."
          }
        />
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
          {data.syllabi.map((s) => (
            <Link key={s.id} href={`/admin/curriculum/${s.id}`} className="flex flex-col gap-1 p-4 hover:bg-surface sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-ink">
                    Class {s.classLevel} · {s.subject.name}
                  </p>
                  <Badge tone={SYLLABUS_STATUS_TONE[s.status]}>{SYLLABUS_STATUS_LABEL[s.status]}</Badge>
                </div>
                <p className="text-xs text-muted">
                  {s.board.name} · {s.academicYear.label} · v{s.version}
                  {s.title ? ` · ${s.title}` : ""} · {s.chapterCount} chapter{s.chapterCount === 1 ? "" : "s"}
                </p>
              </div>
              <p className="text-xs text-muted-2">Updated {new Date(s.updatedAt).toLocaleDateString()}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateSyllabusForm({
  catalog,
  defaults,
  onCancel,
  onCreated,
}: {
  catalog: CatalogResponse;
  defaults: { boardId: string; classLevel: string; subjectId: string; academicYearId: string };
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const activeBoards = catalog.boards.filter((b) => b.isActive);
  const [form, setForm] = useState({
    boardId: defaults.boardId || activeBoards[0]?.id || "",
    classLevel: defaults.classLevel || "6",
    subjectId: defaults.subjectId || catalog.subjects[0]?.id || "",
    academicYearId: defaults.academicYearId || catalog.academicYears[0]?.id || "",
    title: "",
  });
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetchWithToast(
      "/api/admin/curriculum/syllabi",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, classLevel: Number(form.classLevel), title: form.title || null }),
      },
      { error: "Could not create the syllabus", success: "Draft syllabus created" },
    );
    setSaving(false);
    if (res) onCreated(((await res.json()) as { syllabus: { id: string } }).syllabus.id);
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Board
        <Select value={form.boardId} onChange={set("boardId")} required>
          {activeBoards.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Class
        <Select value={form.classLevel} onChange={set("classLevel")} required>
          {CLASS_LEVELS.map((c) => (
            <option key={c} value={c}>Class {c}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Subject
        <Select value={form.subjectId} onChange={set("subjectId")} required>
          {catalog.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Academic year
        <Select value={form.academicYearId} onChange={set("academicYearId")} required>
          {catalog.academicYears.map((y) => (
            <option key={y.id} value={y.id}>{y.label}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-2">
        Title (optional)
        <Input value={form.title} onChange={set("title")} maxLength={160} placeholder="e.g. NCERT-aligned, rationalised 2026" />
      </label>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create draft"}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
      <p className="text-xs text-muted sm:col-span-2 lg:col-span-3">
        If a syllabus already exists for this combination, this creates the next version as a draft. Tip: to start from an
        existing one, open it and use “Clone”.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------------------

function BoardsTab({ catalog }: { catalog: CatalogResponse }) {
  const [form, setForm] = useState({ code: "", name: "", kind: "STATE" });
  const [saving, setSaving] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetchWithToast(
      "/api/admin/curriculum/boards",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) },
      { error: "Could not add the board", success: "Board added" },
    );
    setSaving(false);
    if (res) {
      setForm({ code: "", name: "", kind: "STATE" });
      invalidateApi("/api/admin/curriculum");
    }
  }

  async function toggle(id: string, isActive: boolean) {
    const res = await fetchWithToast(
      `/api/admin/curriculum/boards/${id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive }) },
      { error: "Could not update the board", success: isActive ? "Board activated" : "Board hidden from students" },
    );
    if (res) invalidateApi("/api/admin/curriculum");
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={add} className="grid gap-2 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[140px_1fr_180px_auto]">
        <Input aria-label="Board code" placeholder="Code, e.g. MH-SSC" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
        <Input aria-label="Board name" placeholder="Name, e.g. Maharashtra State Board" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <Select aria-label="Board type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="CENTRAL">Central</option>
          <option value="STATE">State</option>
          <option value="INTERNATIONAL">International</option>
          <option value="OTHER">Other</option>
        </Select>
        <Button type="submit" disabled={saving}><Plus className="h-4 w-4" aria-hidden /> Add board</Button>
      </form>
      {catalog.boards.length === 0 ? (
        <EmptyState icon={Landmark} title="No boards yet" description="Run the database seed to add CBSE and CISCE, or add one above." />
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
          {catalog.boards.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-semibold text-ink">{b.name}</p>
                <p className="text-xs text-muted">{b.code} · {b.kind.toLowerCase()}</p>
              </div>
              <div className="flex items-center gap-2">
                {!b.isActive ? <Badge tone="outline">Hidden</Badge> : null}
                <Button size="sm" variant="secondary-outline" onClick={() => toggle(b.id, !b.isActive)}>
                  {b.isActive ? "Hide" : "Activate"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function YearsTab({ catalog }: { catalog: CatalogResponse }) {
  const [form, setForm] = useState({ label: "", startsOn: "", endsOn: "" });
  const [saving, setSaving] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetchWithToast(
      "/api/admin/curriculum/years",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, isCurrent: false }) },
      { error: "Could not add the academic year", success: "Academic year added" },
    );
    setSaving(false);
    if (res) {
      setForm({ label: "", startsOn: "", endsOn: "" });
      invalidateApi("/api/admin/curriculum");
    }
  }

  async function makeCurrent(id: string) {
    const res = await fetchWithToast(
      `/api/admin/curriculum/years/${id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isCurrent: true }) },
      { error: "Could not change the current year", success: "Current academic year updated" },
    );
    if (res) invalidateApi("/api/admin/curriculum");
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={add} className="grid gap-2 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[140px_1fr_1fr_auto]">
        <Input aria-label="Label" placeholder="2028-29" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required />
        <Input aria-label="Starts on" type="date" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} required />
        <Input aria-label="Ends on" type="date" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} required />
        <Button type="submit" disabled={saving}><Plus className="h-4 w-4" aria-hidden /> Add year</Button>
      </form>
      <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
        {catalog.academicYears.map((y) => (
          <div key={y.id} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-semibold text-ink">{y.label}</p>
              <p className="text-xs text-muted">
                {new Date(y.startsOn).toLocaleDateString()} – {new Date(y.endsOn).toLocaleDateString()}
              </p>
            </div>
            {y.isCurrent ? (
              <Badge>Current</Badge>
            ) : (
              <Button size="sm" variant="secondary-outline" onClick={() => makeCurrent(y.id)}>Make current</Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
