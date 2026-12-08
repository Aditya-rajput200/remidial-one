"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";

type Initial = { rating: number; comment: string; displayName: string; city: string; consentToPublish: boolean; submitted: boolean };

const LABELS = ["", "Poor", "Below expectations", "Okay", "Good", "Excellent"];

export function ReviewForm({ token, googleUrl, published, initial }: { token: string; googleUrl: string | null; published: boolean; initial: Initial }) {
  const [rating, setRating] = useState(initial.rating);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(initial.comment);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [city, setCity] = useState(initial.city);
  const [consent, setConsent] = useState(initial.consentToPublish);
  const [done, setDone] = useState(initial.submitted);
  const [editing, setEditing] = useState(!initial.submitted);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) {
      setError("Please choose a rating from 1 to 5 stars.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment, displayName, city, consentToPublish: consent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save your feedback. Please try again.");
      setDone(true);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your feedback. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function openGoogle() {
    void fetch(`/api/reviews/${encodeURIComponent(token)}/google`, { method: "POST", keepalive: true }).catch(() => null);
  }

  if (done && !editing) {
    return (
      <div className="mt-8">
        <div className="rounded-2xl bg-lime/20 p-5">
          <p className="text-base font-semibold text-ink">Thank you. Your feedback has reached our team.</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink/80">
            {consent
              ? "You allowed us to show it on our website, so it may appear there after a quick check. You can withdraw that at any time from this page."
              : "It stays private: it won't appear on our website."}
          </p>
        </div>
        {googleUrl ? (
          <div className="mt-6 rounded-2xl border border-border p-5">
            <p className="text-base font-semibold text-ink">Would you also share your experience on Google?</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Other parents read Google reviews when choosing a tutor. Whatever your experience was, an honest review there helps them decide. You&apos;ll need to be signed in to Google.
            </p>
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={openGoogle}
              className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90"
            >
              Write a review on Google
            </a>
          </div>
        ) : null}
        <button type="button" onClick={() => setEditing(true)} className="mt-6 text-sm font-medium text-ink underline underline-offset-2">
          Edit my feedback
        </button>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-6" noValidate>
      <fieldset>
        <legend className="text-sm font-medium text-ink">Your rating</legend>
        <div className="mt-2 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n > 1 ? "s" : ""}: ${LABELS[n]}`}
              aria-pressed={rating === n}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="rounded-md p-1"
            >
              <Star className={cn("h-9 w-9 transition-colors", n <= shown ? "fill-amber-400 text-amber-400" : "text-border-strong")} aria-hidden />
            </button>
          ))}
          <span className="ml-2 text-sm text-muted">{shown ? LABELS[shown] : ""}</span>
        </div>
      </fieldset>

      <FormField label="What went well, and what could be better?" htmlFor="review-comment" hint="A few sentences is plenty. Please don't include phone numbers or school names.">
        <Textarea id="review-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1500} placeholder="For example: how the mentor explained, whether your child felt comfortable, what changed…" />
      </FormField>

      <label className="flex items-start gap-3 rounded-2xl border border-border p-4 text-sm leading-relaxed text-ink">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" />
        <span>
          You may show my rating and comment on the Remedial One website with the name below. <span className="text-muted">(Optional. We never show your child&apos;s name, your phone number or email.)</span>
        </span>
      </label>

      {consent ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name to show" htmlFor="review-name">
            <Input id="review-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
          </FormField>
          <FormField label="City (optional)" htmlFor="review-city">
            <Input id="review-city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="e.g. Delhi" />
          </FormField>
        </div>
      ) : null}

      {published ? <p className="text-xs text-muted">This review is on our website. Saving changes takes it off until our team checks it again; untick the box to withdraw it.</p> : null}
      {error ? (
        <p className="text-sm font-medium text-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary-black" size="lg" disabled={saving}>
        {saving ? "Sending…" : "Send feedback"}
      </Button>
    </form>
  );
}
