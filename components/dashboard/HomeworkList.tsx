"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardList, Check, Trash2 } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import type { HomeworkDto } from "@/lib/classes/reports";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { confirmToast, toast, toastError } from "@/lib/toast";

const FILTERS = [
  { key: "open", label: "To do" },
  { key: "submitted", label: "Handed in" },
  { key: "reviewed", label: "Reviewed" },
] as const;

type Filter = (typeof FILTERS)[number]["key"];

function matches(item: HomeworkDto, filter: Filter) {
  if (filter === "open") return item.status === "ASSIGNED";
  if (filter === "submitted") return item.status === "SUBMITTED";
  return item.status === "REVIEWED";
}

/**
 * Homework set at the end of classes. A student hands work in (with an
 * optional note); a teacher reviews handed-in work, or removes something set
 * by mistake before it's handed in. Each side only sees the controls it is
 * allowed to use — the API enforces the same rules (lib/classes/reports.ts).
 */
export function HomeworkList({ viewer }: { viewer: "student" | "mentor" }) {
  const { data, error } = useApi<{ homework: HomeworkDto[] }>("/api/homework");
  const [filter, setFilter] = useState<Filter>(viewer === "mentor" ? "submitted" : "open");

  if (error) {
    return (
      <p role="alert" className="text-sm font-medium text-error">
        {error}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-48 w-full rounded-2xl" />;

  const items = data.homework.filter((item) => matches(item, filter));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex w-fit gap-1 rounded-full border border-border bg-white p-1" role="tablist">
        {FILTERS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={filter === option.key}
            onClick={() => setFilter(option.key)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150",
              filter === option.key ? "bg-ink text-white" : "text-muted hover:text-ink",
            )}
          >
            {option.label} ({data.homework.filter((item) => matches(item, option.key)).length})
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={filter === "open" ? "Nothing to do" : "Nothing here"}
          description={
            viewer === "student"
              ? "Homework your teacher sets after a class shows up here."
              : "Homework you set in your class reports shows up here."
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <HomeworkItem key={item.id} item={item} viewer={viewer} />
          ))}
        </ul>
      )}
    </div>
  );
}

function HomeworkItem({ item, viewer }: { item: HomeworkDto; viewer: "student" | "mentor" }) {
  const [mode, setMode] = useState<"view" | "act">("view");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(body: unknown, method: "PATCH" | "DELETE" = "PATCH", successMessage?: string) {
    setBusy(true);
    try {
      await fetchJson(`/api/homework/${item.id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "PATCH" ? JSON.stringify(body) : undefined,
      });
      invalidateApi("/api/homework");
      invalidateApi("/api/progress");
      setMode("view");
      setText("");
      if (successMessage) toast.success(successMessage);
    } catch (sendError) {
      toastError(sendError);
    } finally {
      setBusy(false);
    }
  }

  const due = item.dueAt
    ? new Date(item.dueAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
    : null;

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink">{item.title}</h3>
            {item.overdue ? (
              <Badge tone="ink">overdue</Badge>
            ) : item.status === "SUBMITTED" ? (
              <Badge tone="outline">handed in</Badge>
            ) : item.status === "REVIEWED" ? (
              <Badge tone="lime">reviewed</Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted">
            {item.subjectName} · {viewer === "student" ? item.mentorName : item.studentName}
            {due ? ` · due ${due}` : ""}
          </p>
        </div>
        <Link
          href={viewer === "student" ? `/student/classes/${item.bookingId}` : `/mentor/classes/${item.bookingId}/report`}
          className="text-xs font-semibold text-ink underline underline-offset-4"
        >
          From the {new Date(item.classAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} class
        </Link>
      </div>

      {item.instructions ? <p className="whitespace-pre-wrap text-sm text-ink">{item.instructions}</p> : null}

      {item.submissionNote ? (
        <p className="rounded-xl bg-surface p-3 text-sm text-ink">
          <span className="block text-xs font-semibold uppercase tracking-wide text-muted-2">Student&apos;s note</span>
          {item.submissionNote}
        </p>
      ) : null}
      {item.feedback ? (
        <p className="rounded-xl bg-lime-soft p-3 text-sm text-ink">
          <span className="block text-xs font-semibold uppercase tracking-wide text-muted-2">Teacher&apos;s feedback</span>
          {item.feedback}
        </p>
      ) : null}

      {mode === "act" ? (
        <div className="flex flex-col gap-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-[70px]"
            placeholder={viewer === "student" ? "Optional note for your teacher" : "Feedback for the student (optional)"}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary-black"
              disabled={busy}
              onClick={() =>
                send(
                  viewer === "student" ? { action: "submit", note: text } : { action: "review", feedback: text },
                  "PATCH",
                  viewer === "student" ? "Homework handed in" : "Feedback sent",
                )
              }
            >
              {busy ? "Saving…" : viewer === "student" ? "Hand it in" : "Mark reviewed"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {viewer === "student" && item.status === "ASSIGNED" ? (
            <Button size="sm" variant="primary-lime" className="gap-1.5" onClick={() => setMode("act")}>
              <Check className="h-4 w-4" aria-hidden />
              Mark as done
            </Button>
          ) : null}
          {viewer === "mentor" && item.status === "SUBMITTED" ? (
            <Button size="sm" variant="primary-black" className="gap-1.5" onClick={() => setMode("act")}>
              <Check className="h-4 w-4" aria-hidden />
              Review
            </Button>
          ) : null}
          {viewer === "mentor" && item.status === "ASSIGNED" ? (
            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-error hover:bg-error-soft"
              disabled={busy}
              onClick={async () => {
                const ok = await confirmToast(`Remove "${item.title}"?`, {
                  description: "The student will no longer see it.",
                  confirmLabel: "Remove",
                  destructive: true,
                });
                if (ok) void send(null, "DELETE", "Homework removed");
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              Remove
            </Button>
          ) : null}
        </div>
      )}
    </li>
  );
}
