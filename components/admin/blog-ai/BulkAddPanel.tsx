"use client";

import { useMemo, useState } from "react";
import { ListPlus, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { parseBulkTopics } from "./parseBulkTopics";
import { blogAiApi } from "./api";
import type { DuplicateWarning } from "./api";
import { SEARCH_INTENT_LABELS } from "@/lib/blog-ai/statusMeta";

const EXAMPLE = `# topic | primary keyword | secondary, keywords | word count | intent | category
How to tell if your child has a maths learning gap | maths learning gap | remedial maths, class 8 maths | 1200 | informational
Group tuition vs 1-to-1: which is right for your child | 1-to-1 tuition | group classes, personalised learning | 1000 | informational | Comparisons
Preparing for CBSE Class 10 boards with a remedial plan | cbse class 10 preparation | board exam revision | 1400 | commercial | Exam prep`;

export function BulkAddPanel({ onClose, onQueued }: { onClose: () => void; onQueued: (count: number) => void }) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dupes, setDupes] = useState<DuplicateWarning[]>([]);
  const [createdCount, setCreatedCount] = useState(0);
  const [autoApprove, setAutoApprove] = useState(false);
  const [category, setCategory] = useState("General");

  const { items, errors } = useMemo(() => parseBulkTopics(text), [text]);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      const { created, duplicateWarnings } = await blogAiApi.bulkCreate(items, {
        autoApprove,
        category: category.trim() || "General",
      });
      if (duplicateWarnings?.length) {
        // Rows are queued regardless — show the warnings, don't auto-close.
        setCreatedCount(created);
        setDupes(duplicateWarnings);
      } else {
        onQueued(created);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <ListPlus className="h-4 w-4" aria-hidden /> Bulk-add topics
          </h3>
          <p className="text-xs text-muted">
            One topic per line. Columns separated by a tab or <code>|</code>:{" "}
            <span className="text-ink">topic | primary keyword | secondary, keywords | word count | intent</span>. Only
            the first two are required. Rows are queued now; generate outlines from the list.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="text-muted hover:text-ink">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={EXAMPLE}
        className="min-h-40 font-mono text-[13px]"
        spellCheck={false}
      />

      <div className="flex flex-col gap-1">
        <label htmlFor="bulk-category" className="text-sm font-medium text-ink">
          Category for this batch
        </label>
        <Input
          id="bulk-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="General"
          className="h-10 max-w-xs"
        />
        <p className="text-xs text-muted">Groups these rows in the admin list. A 6th `| category` column on a line overrides it.</p>
      </div>

      <label className="flex items-start gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={autoApprove}
          onChange={(e) => setAutoApprove(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Auto-generate these daily
          <span className="block text-xs text-muted">
            The 7&nbsp;AM cron will run outline → draft → QA on one queued topic per day and leave it ready for review. You
            still approve and publish.
          </span>
        </span>
      </label>

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] text-xs">
            <thead>
              <tr className="border-b border-border text-left uppercase tracking-wide text-muted-2">
                <th className="px-3 py-2 font-medium">Topic</th>
                <th className="px-3 py-2 font-medium">Primary keyword</th>
                <th className="px-3 py-2 font-medium">Secondary</th>
                <th className="px-3 py-2 font-medium">Words</th>
                <th className="px-3 py-2 font-medium">Intent</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-ink">{it.topic}</td>
                  <td className="px-3 py-2 text-muted">{it.primaryKeyword}</td>
                  <td className="px-3 py-2 text-muted">{it.secondaryKeywords.join(", ") || "—"}</td>
                  <td className="px-3 py-2 text-muted">{it.targetWordCount}</td>
                  <td className="px-3 py-2 text-muted">{SEARCH_INTENT_LABELS[it.searchIntent] ?? it.searchIntent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {errors.length > 0 ? (
        <ul className="rounded-xl bg-warning-soft px-4 py-3 text-xs text-warning">
          {errors.map((err, i) => (
            <li key={i}>{err}</li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-error-soft px-4 py-3 text-sm font-medium text-error" role="alert">
          {error}
        </p>
      ) : null}

      {dupes.length > 0 ? (
        <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs text-warning">
          <p className="font-semibold">
            Queued — but {dupes.length} topic{dupes.length === 1 ? "" : "s"} look like near-duplicates of existing content:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {dupes.map((d, i) => (
              <li key={i}>
                <span className="text-ink">{d.topic}</span> ≈ {d.similarTo}
              </li>
            ))}
          </ul>
          <p className="mt-1">Review or delete them from the list before generating outlines.</p>
        </div>
      ) : null}

      <div className="flex justify-end gap-2">
        {dupes.length > 0 ? (
          <Button type="button" variant="primary-lime" onClick={() => onQueued(createdCount)}>
            Done
          </Button>
        ) : (
          <>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary-lime"
              onClick={handleSubmit}
              disabled={submitting || items.length === 0}
              className="gap-1.5"
            >
              <ListPlus className="h-4 w-4" aria-hidden />
              {submitting ? "Queuing…" : `Queue ${items.length || ""} topic${items.length === 1 ? "" : "s"}`}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
