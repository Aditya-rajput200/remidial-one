"use client";

import { useState } from "react";
import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Segmented, formatDate } from "@/components/admin/leads/LeadUi";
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

type AdminQuery = {
  id: string;
  queryNumber: number;
  category: string;
  description: string;
  priority: string;
  status: string;
  resolutionNotes: string | null;
  createdAt: string;
  subject: { name: string } | null;
  student: { id: string; user: { name: string } };
  raisedBy: { name: string; role: string };
  assignedTo: { id: string; name: string } | null;
  events: { fromStatus: string | null; toStatus: string | null; note: string | null; createdAt: string; actor: { name: string } | null }[];
};

/** The query queue — used on /admin/queries and (scoped) on a student's record. */
export function QueryQueue({ studentId, compact = false }: { studentId?: string; compact?: boolean }) {
  const [status, setStatus] = useState<"active" | "RESOLVED" | "all">("active");
  const [assignee, setAssignee] = useState("");
  const p = new URLSearchParams({ status, limit: "50" });
  if (assignee) p.set("assignee", assignee);
  if (studentId) p.set("studentId", studentId);
  const { data, refresh } = useApi<{ queries: AdminQuery[]; total: number }>(`/api/admin/queries?${p.toString()}`, { keepPreviousData: true });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { key: "active", label: "Open & in progress" },
            { key: "RESOLVED", label: "Resolved" },
            { key: "all", label: "All" },
          ]}
        />
        {!studentId ? (
          <select aria-label="Assignee" className="h-10 rounded-full border border-border bg-white px-3 text-sm" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Anyone</option>
            <option value="mine">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
          </select>
        ) : null}
      </div>
      {!data ? (
        <SkeletonList rows={3} />
      ) : data.queries.length === 0 ? (
        compact ? (
          <p className="text-sm text-muted-2">No queries.</p>
        ) : (
          <EmptyState icon={LifeBuoy} title="No queries here" description="Student and parent queries appear here as they're raised." />
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {data.queries.map((q) => (
            <QueryCard key={q.id} q={q} showStudent={!studentId} onChanged={() => void refresh()} />
          ))}
        </ul>
      )}
    </div>
  );
}

function QueryCard({ q, showStudent, onChanged }: { q: AdminQuery; showStudent: boolean; onChanged: () => void }) {
  const [notes, setNotes] = useState(q.resolutionNotes ?? "");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  async function patch(body: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      await fetchJson(`/api/admin/queries/${q.id}`, { method: "PATCH", body: JSON.stringify(body) });
      toast.success(success);
      onChanged();
    } catch (error) {
      toastError(error, "Could not update the query.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[q.status])}>{STATUS_LABEL[q.status]}</span>
            <span className="text-xs text-muted-2">Q-{String(q.queryNumber).padStart(4, "0")}</span>
            <span className={cn("text-xs", q.priority === "URGENT" ? "font-semibold text-error" : q.priority === "HIGH" ? "text-amber-700" : "text-muted")}>
              {q.priority.toLowerCase()}
            </span>
          </div>
          <div className="mt-1 font-medium text-ink">
            {CATEGORY_LABEL[q.category] ?? q.category}
            {q.subject ? <span className="text-muted"> · {q.subject.name}</span> : null}
          </div>
          {showStudent ? (
            <Link href={`/admin/students/${q.student.id}`} className="text-sm text-ink underline-offset-4 hover:underline">
              {q.student.user.name}
            </Link>
          ) : null}
          <div className="text-xs text-muted">
            Raised by {q.raisedBy.name} ({q.raisedBy.role.toLowerCase()}) · {formatDate(q.createdAt, true)} · {q.assignedTo ? `with ${q.assignedTo.name}` : "unassigned"}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!q.assignedTo ? (
            <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => patch({ assignedToId: "me" }, "Assigned")}>
              Take it
            </Button>
          ) : null}
          {q.status === "OPEN" ? (
            <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => patch({ status: "IN_PROGRESS" }, "Marked in progress")}>
              Start
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "Close" : q.status === "RESOLVED" ? "Details" : "Resolve"}
          </Button>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{q.description}</p>
      {expanded ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          <ol className="flex flex-col gap-1 text-xs text-muted">
            {q.events.map((e, i) => (
              <li key={i}>
                {formatDate(e.createdAt, true)} — {e.actor?.name ?? "System"}
                {e.toStatus ? `: ${e.fromStatus ? `${STATUS_LABEL[e.fromStatus]} → ` : ""}${STATUS_LABEL[e.toStatus]}` : ""}
                {e.note ? ` — ${e.note}` : ""}
              </li>
            ))}
          </ol>
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Resolution notes (shown to the student/parent)" aria-label="Resolution notes" />
          <div className="flex flex-wrap justify-end gap-2">
            {q.status === "RESOLVED" ? (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => patch({ status: "IN_PROGRESS", note: "Reopened" }, "Query reopened")}>
                Reopen
              </Button>
            ) : null}
            <Button size="sm" variant="primary-black" disabled={busy || !notes.trim()} onClick={() => patch({ status: "RESOLVED", resolutionNotes: notes.trim() }, "Query resolved")}>
              {q.status === "RESOLVED" ? "Update resolution" : "Mark resolved"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
