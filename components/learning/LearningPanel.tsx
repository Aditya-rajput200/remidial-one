"use client";

import { useState } from "react";
import { Flame, MessageSquarePlus } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { MasteryBadge } from "@/components/learning/MasteryBadge";
import { MASTERY_NAMES, type LearningSummary } from "@/components/learning/types";
import { fetchWithToast } from "@/lib/toast";

type Summary = LearningSummary & { teacherNotes?: { id: string; content: string; createdAt: string; author: string }[] };

/**
 * Read-only learning view of one student for parents and mentors (brief §15):
 * what they're learning, where they're strong, where they need support,
 * consistency, what's suggested next. Nobody can change marks from here;
 * a mentor can add a revision suggestion.
 */
export function LearningPanel({ studentId }: { studentId: string }) {
  const url = `/api/learning/${encodeURIComponent(studentId)}`;
  const { data, error } = useApi<Summary>(url);
  if (error) return <p className="text-sm text-muted">{error}</p>;
  if (!data) return <SkeletonList rows={3} />;
  if (!data.hasProfile) return <p className="text-sm text-muted">No class/board set up yet, so there&apos;s no syllabus progress to show.</p>;

  const canSuggest = data.viewer === "MENTOR" || data.viewer === "STAFF";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Active days (last 2 weeks)" value={`${data.progress.activeDaysLast14} / 14`} />
        <Stat label="Current streak" value={<span className="inline-flex items-center gap-1"><Flame className="h-4 w-4 text-error" aria-hidden />{data.progress.streak} days</span>} />
        <Stat label="Topics practised" value={data.topics.length} />
      </div>

      <section className="rounded-2xl border border-border bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-ink">Subjects</h3>
        <ul className="flex flex-col gap-1.5 text-sm">
          {data.subjects.map((s) => (
            <li key={s.subjectId} className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{s.subjectName}</span>
              <span className="text-xs text-muted">
                {!s.syllabusReady
                  ? "syllabus coming soon"
                  : s.averageLevel === null
                    ? "not started yet"
                    : `${s.topicsAssessed} topic${s.topicsAssessed === 1 ? "" : "s"} · average level ${s.averageLevel} (${MASTERY_NAMES[Math.round(s.averageLevel)]})`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <TopicList title="Going well" empty="Not enough results yet." topics={data.strengths} stage={data.stage} />
        <TopicList title="Needs support" empty="Nothing flagged — great." topics={data.needsSupport} stage={data.stage} />
      </div>

      {data.recommendations.length ? (
        <section className="rounded-2xl border border-border bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-ink">Suggested next</h3>
          <ul className="flex flex-col gap-2 text-sm">
            {data.recommendations.map((r, i) => (
              <li key={i}>
                <span className="font-medium text-ink">{r.title}</span>
                <span className="block text-xs text-muted">{r.reason} · about {r.minutes} min</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-ink">Recent practice and tests</h3>
        {data.recent.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {data.recent.map((r) => (
              <li key={r.attemptId} className="flex flex-wrap justify-between gap-2">
                <span className="text-ink">{r.title}</span>
                <span className="text-xs text-muted">
                  {r.percentage === null ? "result pending" : `${Math.round(r.percentage)}%`}
                  {r.submittedAt ? ` · ${new Date(r.submittedAt).toLocaleDateString()}` : ""}
                  {r.selfGenerated ? " · practice" : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing finished yet.</p>
        )}
      </section>

      {(data.teacherNotes?.length || canSuggest) ? (
        <section className="rounded-2xl border border-border bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-ink">Teacher suggestions</h3>
          {data.teacherNotes?.length ? (
            <ul className="mb-3 flex flex-col gap-2 text-sm">
              {data.teacherNotes.map((n) => (
                <li key={n.id}>
                  <span className="text-ink">{n.content}</span>
                  <span className="block text-xs text-muted">
                    {n.author} · {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {canSuggest ? <SuggestForm studentId={studentId} url={url} /> : null}
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}

function TopicList({ title, empty, topics, stage }: { title: string; empty: string; topics: LearningSummary["topics"]; stage: LearningSummary["stage"] }) {
  return (
    <section className="rounded-2xl border border-border bg-white p-4">
      <h3 className="mb-2 text-sm font-semibold text-ink">{title}</h3>
      {topics.length ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {topics.map((t) => (
            <li key={t.topicId} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink">
                {t.topicName} <span className="text-xs text-muted">· {t.subjectName}</span>
              </span>
              <MasteryBadge level={t.level} score={t.score} stage={stage ?? "CONCEPTUAL"} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </section>
  );
}

function SuggestForm({ studentId, url }: { studentId: string; url: string }) {
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Textarea rows={2} value={content} maxLength={500} onChange={(e) => setContent(e.target.value)} placeholder="e.g. Revise fractions on a number line before Friday's class" />
      <Button
        size="sm"
        variant="secondary-outline"
        className="w-fit gap-1.5"
        disabled={busy || content.trim().length < 5}
        onClick={async () => {
          setBusy(true);
          const res = await fetchWithToast(
            `/api/learning/${encodeURIComponent(studentId)}/recommendations`,
            { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) },
            { error: "Couldn't add the suggestion", success: "Suggestion sent to the student" },
          );
          setBusy(false);
          if (res) {
            setContent("");
            invalidateApi(url);
          }
        }}
      >
        <MessageSquarePlus className="h-4 w-4" aria-hidden /> Suggest revision
      </Button>
    </div>
  );
}
