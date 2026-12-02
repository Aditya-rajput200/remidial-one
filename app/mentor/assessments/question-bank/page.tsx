"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Search, Plus, Copy, Archive, Library, Download, Upload, History, Send, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  QuestionEditorForm,
  defaultDraft,
  draftToPayload,
  QUESTION_TYPES,
  TYPE_LABELS,
  type QuestionDraft,
  type QuestionType,
} from "@/components/assessment/QuestionEditorForm";
import { STATUS_TONE, STATUS_LABEL } from "@/components/assessment/status";
import { confirmToast, fetchWithToast, toast } from "@/lib/toast";
import { REVIEW_STATUS_LABEL, REVIEW_STATUS_TONE, type ReviewStatus } from "@/components/questionbank/reviewStatus";
import { VersionHistory } from "@/components/questionbank/VersionHistory";

type BankQuestion = {
  id: string;
  type: string;
  text: string;
  difficulty: string;
  difficultyLevel: number;
  status: string;
  source: string;
  usageCount: number;
  defaultMarks: string;
  version: { id: string; versionNo: number; reviewStatus: ReviewStatus; reviewNote: string | null } | null;
  reviewedVersion: { id: string; versionNo: number } | null;
};

export default function QuestionBankPage() {
  // Shared by /mentor/assessments/question-bank and /admin/question-bank (content team).
  const base = usePathname()?.startsWith("/admin") ? "/admin/question-bank" : "/mentor/assessments/question-bank";
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [results, setResults] = useState<BankQuestion[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    if (reviewStatus) params.set("reviewStatus", reviewStatus);
    const res = await fetch(`/api/questions?${params}`);
    if (!res.ok) return;
    const body = await res.json();
    setResults(body.questions as BankQuestion[]);
  }, [q, type, status, reviewStatus]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await refetch();
    })();
    return () => {
      cancelled = true;
    };
  }, [refetch]);

  async function approve(id: string) {
    await fetchWithToast(
      `/api/questions/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPROVED" }),
      },
      { error: "Could not update the question.", success: "Marked ready for your tests" },
    );
    await refetch();
  }

  async function reviewAction(id: string, action: "submit" | "withdraw") {
    const res = await fetch(`/api/questions/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    if (!res) return toast.error("Network error — please try again.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const related = (body.related as { text: string }[] | undefined)?.[0];
      toast.error(body.error ?? "Could not update the review status.", related ? { description: `Existing: “${related.text.slice(0, 100)}”` } : undefined);
      return;
    }
    toast.success(action === "submit" ? "Sent for review" : "Pulled back to draft");
    await refetch();
  }

  async function archive(id: string) {
    const ok = await confirmToast("Archive this question?", {
      description: "It will no longer appear in search but stays linked to any test that already uses it.",
      confirmLabel: "Archive",
    });
    if (!ok) return;
    await fetchWithToast(`/api/questions/${id}`, { method: "DELETE" }, { error: "Could not archive the question.", success: "Question archived" });
    await refetch();
  }

  async function duplicate(id: string) {
    await fetchWithToast(
      `/api/questions/${id}/duplicate`,
      { method: "POST" },
      { error: "Could not duplicate the question.", success: "Question duplicated" },
    );
    await refetch();
  }

  return (
    <div>
      <PageHeader
        title="Question Bank"
        description="Reusable questions you can add to any assessment. Send a question for review to make it available for students' self-practice and generated tests."
        action={
          <div className="flex flex-wrap gap-2">
            <Button href={`${base}/import`} variant="secondary-outline" className="gap-1.5">
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            {/* A file download, not a page: a button that navigates the browser to the CSV endpoint. */}
            <Button variant="secondary-outline" className="gap-1.5" onClick={() => Object.assign(document.createElement("a"), { href: "/api/questions/export", download: "" }).click()}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="primary-lime" className="gap-1.5" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="h-4 w-4" /> New Question
            </Button>
          </div>
        }
      />

      {showCreate ? (
        <Card className="mb-6">
          <CreateQuestionForm
            onCreated={async () => {
              setShowCreate(false);
              await refetch();
            }}
          />
        </Card>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions…" className="pl-11" />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="max-w-56">
          <option value="">All types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t as QuestionType]}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-48">
          <option value="">Any readiness</option>
          <option value="DRAFT">Draft</option>
          <option value="APPROVED">Ready for my tests</option>
        </Select>
        <Select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)} className="max-w-52" aria-label="Review status">
          <option value="">Any review status</option>
          <option value="DRAFT">Not sent for review</option>
          <option value="PENDING_REVIEW">In review</option>
          <option value="NEEDS_CHANGES">Changes requested</option>
          <option value="APPROVED">Reviewed &amp; approved</option>
        </Select>
      </div>

      {results === null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : results.length === 0 ? (
        <EmptyState icon={Library} title="No questions yet" description="Create your first question or generate a batch with AI." />
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
          {results.map((question) => (
            <div key={question.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{question.text}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{TYPE_LABELS[question.type as QuestionType] ?? question.type}</Badge>
                  <Badge tone={STATUS_TONE[question.status] ?? "outline"}>{STATUS_LABEL[question.status] ?? question.status}</Badge>
                  {question.version ? (
                    <Badge tone={REVIEW_STATUS_TONE[question.version.reviewStatus]}>
                      v{question.version.versionNo} · {REVIEW_STATUS_LABEL[question.version.reviewStatus]}
                    </Badge>
                  ) : null}
                  {question.reviewedVersion && question.version && question.reviewedVersion.versionNo !== question.version.versionNo ? (
                    <span className="text-xs text-muted">students still get approved v{question.reviewedVersion.versionNo}</span>
                  ) : null}
                  {question.source === "AI_GENERATED" ? <Badge tone="outline-lime">AI</Badge> : null}
                  {question.source === "IMPORTED" ? <Badge tone="outline">Imported</Badge> : null}
                  <span className="text-xs text-muted">Level {question.difficultyLevel} · used in {question.usageCount} test(s)</span>
                </div>
                {question.version?.reviewStatus === "NEEDS_CHANGES" && question.version.reviewNote ? (
                  <p className="mt-1.5 rounded-lg bg-surface px-3 py-2 text-xs text-ink">Reviewer: {question.version.reviewNote}</p>
                ) : null}
              </div>
              {question.status !== "APPROVED" ? (
                <Button size="sm" variant="secondary-outline" onClick={() => approve(question.id)}>
                  Mark ready
                </Button>
              ) : null}
              {question.version && (question.version.reviewStatus === "DRAFT" || question.version.reviewStatus === "NEEDS_CHANGES") ? (
                <Button size="sm" variant="secondary-outline" className="gap-1.5" onClick={() => reviewAction(question.id, "submit")}>
                  <Send className="h-4 w-4" /> Send for review
                </Button>
              ) : null}
              {question.version?.reviewStatus === "PENDING_REVIEW" ? (
                <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => reviewAction(question.id, "withdraw")}>
                  <Undo2 className="h-4 w-4" /> Withdraw
                </Button>
              ) : null}
              <button onClick={() => setHistoryFor(historyFor === question.id ? null : question.id)} className="text-muted hover:text-ink" aria-label="Version history" aria-expanded={historyFor === question.id}>
                <History className="h-4 w-4" />
              </button>
              <button onClick={() => duplicate(question.id)} className="text-muted hover:text-ink" aria-label="Duplicate">
                <Copy className="h-4 w-4" />
              </button>
              <button onClick={() => archive(question.id)} className="text-muted hover:text-error" aria-label="Archive">
                <Archive className="h-4 w-4" />
              </button>
            </div>
            {historyFor === question.id ? <VersionHistory questionId={question.id} /> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateQuestionForm({ onCreated }: { onCreated: () => void }) {
  const [draft, setDraft] = useState<QuestionDraft>(defaultDraft());
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!draft.text.trim()) {
      toast.error("Add question text.");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draftToPayload(draft)),
    });
    setSaving(false);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(body?.error ?? "Could not create question.");
      return;
    }
    const exact = (body?.duplicates?.exact ?? []) as { text: string }[];
    const near = (body?.duplicates?.near ?? []) as { text: string; similarity: number }[];
    if (exact.length) toast.warning("Saved — but an identical question already exists, so it can't be sent for review as is.", { description: `“${exact[0].text.slice(0, 100)}”` });
    else if (near.length) toast.warning("Saved — a very similar question already exists.", { description: `“${near[0].text.slice(0, 100)}” (${Math.round(near[0].similarity * 100)}% similar)` });
    else toast.success("Question saved");
    setDraft(defaultDraft());
    onCreated();
  }

  return (
    <div className="flex flex-col gap-4">
      <QuestionEditorForm draft={draft} onChange={setDraft} />
      <div className="flex items-center gap-3">
        <Button variant="primary-lime" onClick={handleSubmit} disabled={saving}>
          {saving ? "Saving…" : "Save Question"}
        </Button>
      </div>
    </div>
  );
}
