"use client";

import { useState } from "react";
import { LifeBuoy, Plus } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";

const CATEGORY_LABEL: Record<string, string> = {
  DOUBT: "Doubt in a topic",
  EXTRA_CLASS: "Need another class",
  TIMING_CHANGE: "Change class timing",
  TEACHER_CHANGE: "Change teacher",
  TEST_HELP: "Help with a test",
  PAYMENT: "Payment question",
  OTHER: "Something else",
};
const STATUS_STYLE: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-800",
  IN_PROGRESS: "bg-sky-50 text-sky-800",
  RESOLVED: "bg-lime-soft text-ink",
};
const STATUS_LABEL: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved" };

type Query = {
  id: string;
  queryNumber: number;
  category: string;
  description: string;
  status: string;
  resolutionNotes: string | null;
  createdAt: string;
  subject: { name: string } | null;
  student: { id: string; user: { name: string } };
  events: { toStatus: string | null; note: string | null; createdAt: string }[];
};

/**
 * Student/parent queries: raise one, follow its status. `children` is set on
 * the parent dashboard so a parent with several children picks which one.
 */
export function QueriesView({ kids }: { kids?: { id: string; name: string }[] }) {
  const { data, refresh } = useApi<{ queries: Query[] }>("/api/queries");
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("DOUBT");
  const [description, setDescription] = useState("");
  const [studentId, setStudentId] = useState(kids?.[0]?.id ?? "");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (description.trim().length < 5) return toast.error("Tell us a little more.");
    setSaving(true);
    try {
      await fetchJson("/api/queries", {
        method: "POST",
        body: JSON.stringify({ category, description: description.trim(), ...(kids?.length ? { studentId } : {}) }),
      });
      toast.success("Query sent — we'll get back to you soon");
      setDescription("");
      setOpen(false);
      await refresh();
    } catch (error) {
      toastError(error, "Could not send your query.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Queries"
        description="Ask for an extra class, a timing change, help with a doubt or a payment question. You can follow the status here."
        action={
          <Button size="sm" variant="primary-lime" onClick={() => setOpen((o) => !o)}>
            <Plus className="h-4 w-4" aria-hidden /> New query
          </Button>
        }
      />
      {open ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4 sm:p-5">
          {kids && kids.length > 1 ? (
            <label className="flex flex-col gap-1 text-sm text-ink">
              For
              <select className="h-12 rounded-xl border border-border bg-white px-3" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                {kids.map((k) => (
                  <option key={k.id} value={k.id}>{k.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-sm text-ink">
            What is it about?
            <select className="h-12 rounded-xl border border-border bg-white px-3" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what you need" aria-label="Description" />
          <div className="flex justify-end gap-2">
            <Button size="md" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="md" variant="primary-black" onClick={submit} disabled={saving}>
              {saving ? "Sending…" : "Send query"}
            </Button>
          </div>
        </section>
      ) : null}

      {!data ? (
        <SkeletonList rows={3} />
      ) : data.queries.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No queries yet" description="Raise one any time — the team usually replies within a working day." />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.queries.map((q) => (
            <li key={q.id} className="rounded-2xl border border-border bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {CATEGORY_LABEL[q.category] ?? q.category}
                  {kids && kids.length > 1 ? <span className="text-sm text-muted"> · {q.student.user.name}</span> : null}
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[q.status])}>{STATUS_LABEL[q.status]}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{q.description}</p>
              {q.resolutionNotes && q.status === "RESOLVED" ? (
                <p className="mt-2 rounded-lg bg-lime-soft p-2.5 text-sm text-ink">
                  <strong>Resolution:</strong> {q.resolutionNotes}
                </p>
              ) : null}
              <p className="mt-2 text-xs text-muted-2">
                Q-{String(q.queryNumber).padStart(4, "0")} · raised{" "}
                {new Date(q.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
