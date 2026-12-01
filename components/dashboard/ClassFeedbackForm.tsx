"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";

type State = {
  eligible: boolean;
  reason: string | null;
  teacherName: string;
  feedback: { teachingQuality: number; clarity: number; punctuality: number; overall: number; review: string | null } | null;
};

const CRITERIA = [
  { key: "teachingQuality", label: "Teaching quality" },
  { key: "clarity", label: "Explanation clarity" },
  { key: "punctuality", label: "Punctuality" },
  { key: "overall", label: "Overall" },
] as const;
type Key = (typeof CRITERIA)[number]["key"];

function StarInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} of 5`}
          onClick={() => onChange(n)}
          className="p-1"
        >
          <Star className={cn("h-6 w-6", n <= value ? "fill-current text-amber-500" : "text-border-strong")} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** Rate an attended class. Shown on the student's class page. */
export function ClassFeedbackForm({ bookingId }: { bookingId: string }) {
  const { data, refresh } = useApi<State>(`/api/classes/${bookingId}/feedback`);
  const [scores, setScores] = useState<Record<Key, number>>({ teachingQuality: 0, clarity: 0, punctuality: 0, overall: 0 });
  const [review, setReview] = useState("");
  const [saving, setSaving] = useState(false);

  if (!data) return null;

  if (data.feedback) {
    return (
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="font-semibold text-ink">Your feedback</h2>
        <p className="mt-1 text-sm text-muted">
          Thanks — you rated this class {data.feedback.overall}/5 overall.
          {data.feedback.review ? ` “${data.feedback.review}”` : ""}
        </p>
      </section>
    );
  }
  if (!data.eligible) {
    return data.reason ? <p className="text-xs text-muted-2">{data.reason}</p> : null;
  }

  async function submit() {
    if (CRITERIA.some((c) => scores[c.key] === 0)) {
      toast.error("Give each one a rating from 1 to 5.");
      return;
    }
    setSaving(true);
    try {
      await fetchJson(`/api/classes/${bookingId}/feedback`, {
        method: "POST",
        body: JSON.stringify({ ...scores, review: review.trim() || null }),
      });
      toast.success("Thanks for your feedback");
      await refresh();
    } catch (error) {
      toastError(error, "Could not save your feedback.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
      <div>
        <h2 className="font-semibold text-ink">Rate this class with {data.teacherName}</h2>
        <p className="text-sm text-muted">Your feedback helps us keep teaching quality high. You can rate each class once.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {CRITERIA.map((c) => (
          <div key={c.key} className="flex flex-col gap-1">
            <span className="text-sm text-ink">{c.label}</span>
            <StarInput label={c.label} value={scores[c.key]} onChange={(n) => setScores((s) => ({ ...s, [c.key]: n }))} />
          </div>
        ))}
      </div>
      <Textarea
        rows={3}
        placeholder="Anything you'd like to add? (optional)"
        value={review}
        onChange={(e) => setReview(e.target.value)}
        aria-label="Written review"
      />
      <div className="flex justify-end">
        <Button size="sm" variant="primary-black" disabled={saving} onClick={submit}>
          {saving ? "Sending…" : "Submit feedback"}
        </Button>
      </div>
    </section>
  );
}
