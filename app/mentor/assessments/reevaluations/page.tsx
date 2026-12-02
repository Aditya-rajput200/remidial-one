"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Textarea";
import { fetchWithToast } from "@/lib/toast";

type Request = {
  id: string;
  status: "OPEN" | "ACCEPTED";
  reason: string;
  createdAt: string;
  student: { user: { name: string } };
  questionAttempt: {
    id: string;
    marksObtained: string | null;
    studentAssessmentId: string;
    moduleQuestion: { marks: string };
    question: { text: string };
    questionVersion: { text: string } | null;
    studentAssessment: { assessment: { id: string; title: string } };
  };
};

/** Students' re-check requests on this mentor's tests: accept (reopens the answer for re-marking) or reject with a reason. */
export default function ReevaluationsPage() {
  const { data, error, refresh } = useApi<{ requests: Request[] }>("/api/mentor/reevaluations");

  return (
    <div className="flex flex-col gap-5">
      <Link href="/mentor/assessments" className="flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Assessments
      </Link>
      <PageHeader
        title="Re-check requests"
        description="Accepting reopens that one answer for re-marking (with a reason); the student keeps seeing the published result until you save the new mark."
      />
      {error ? (
        <p className="text-sm text-muted">{error}</p>
      ) : !data ? (
        <SkeletonList rows={3} />
      ) : data.requests.length === 0 ? (
        <EmptyState icon={RotateCcw} title="No re-check requests" description="When a student asks for a written answer to be re-checked, it shows up here." />
      ) : (
        data.requests.map((r) => <RequestCard key={r.id} request={r} onDone={refresh} />)
      )}
    </div>
  );
}

function RequestCard({ request: r, onDone }: { request: Request; onDone: () => Promise<unknown> }) {
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState(false);
  const qa = r.questionAttempt;
  const evaluateHref = `/mentor/assessments/${qa.studentAssessment.assessment.id}/evaluate/${qa.studentAssessmentId}`;

  async function decide(decision: "ACCEPT" | "REJECT") {
    setBusy(true);
    const res = await fetchWithToast(
      `/api/mentor/reevaluations/${r.id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, resolution: resolution || null }) },
      { error: "Couldn't save that decision", success: decision === "ACCEPT" ? "Accepted — re-mark the answer" : "Rejected with your explanation" },
    );
    setBusy(false);
    if (res) await onDone();
  }

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={r.status === "ACCEPTED" ? "lime" : "outline"}>{r.status === "ACCEPTED" ? "Accepted — awaiting re-mark" : "New"}</Badge>
        <span>
          {r.student.user.name} · {qa.studentAssessment.assessment.title} · current mark {qa.marksObtained ?? "–"}/{qa.moduleQuestion.marks}
        </span>
        <span className="ml-auto">{new Date(r.createdAt).toLocaleDateString()}</span>
      </div>
      <p className="text-sm text-ink">{qa.questionVersion?.text ?? qa.question.text}</p>
      <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink">“{r.reason}”</p>
      {r.status === "OPEN" ? (
        <div className="flex flex-col gap-2">
          <Textarea rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Explanation for the student (required to reject)" maxLength={1000} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => decide("ACCEPT")} disabled={busy}>Accept & re-mark</Button>
            <Button size="sm" variant="secondary-outline" onClick={() => decide("REJECT")} disabled={busy || !resolution.trim()}>
              Keep the mark
            </Button>
          </div>
        </div>
      ) : (
        <Button href={evaluateHref} size="sm" className="w-fit">
          Open marking
        </Button>
      )}
    </article>
  );
}
