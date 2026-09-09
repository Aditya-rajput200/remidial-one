"use client";

import { useState } from "react";
import { Sparkles, Pencil } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { FormField } from "@/components/ui/FormField";
import { ChipInput } from "./ChipInput";
import { blogAiApi } from "./api";
import type { SerializedDraft, SimilarPost } from "./api";
import { SEARCH_INTENT_LABELS } from "@/lib/blog-ai/statusMeta";

type BusinessContext = { businessName: string; industry: string; city: string; brandVoice: string };

export function SetupForm({
  defaultBusinessContext,
  onCreated,
}: {
  defaultBusinessContext: BusinessContext;
  onCreated: (draft: SerializedDraft, similarPosts: SimilarPost[]) => void;
}) {
  const [topic, setTopic] = useState("");
  const [primaryKeyword, setPrimaryKeyword] = useState("");
  const [secondaryKeywords, setSecondaryKeywords] = useState<string[]>([]);
  const [targetWordCount, setTargetWordCount] = useState(1000);
  const [searchIntent, setSearchIntent] = useState("INFORMATIONAL");
  const [category, setCategory] = useState("General");

  const [bizEditing, setBizEditing] = useState(false);
  const [biz, setBiz] = useState<BusinessContext>(defaultBusinessContext);
  const bizChanged = (Object.keys(biz) as (keyof BusinessContext)[]).some(
    (k) => biz[k].trim() !== defaultBusinessContext[k].trim(),
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = topic.trim().length >= 3 && primaryKeyword.trim().length >= 2 && !submitting;

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      const { draft, similarPosts } = await blogAiApi.generateOutline({
        topic: topic.trim(),
        primaryKeyword: primaryKeyword.trim(),
        secondaryKeywords,
        targetWordCount,
        searchIntent,
        category: category.trim() || "General",
        businessContext: bizChanged ? biz : undefined,
      });
      onCreated(draft, similarPosts ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-5">
        <FormField label="Topic" htmlFor="topic" hint="What is this article about? A sentence is fine.">
          <Textarea
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. How parents can tell if a child has fallen behind in maths, and what to do about it"
            className="min-h-20"
          />
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Primary keyword" htmlFor="primaryKeyword">
            <Input
              id="primaryKeyword"
              value={primaryKeyword}
              onChange={(e) => setPrimaryKeyword(e.target.value)}
              placeholder="e.g. maths tuition for class 8"
            />
          </FormField>
          <FormField label="Target word count" htmlFor="targetWordCount">
            <Input
              id="targetWordCount"
              type="number"
              min={300}
              max={5000}
              step={100}
              value={targetWordCount}
              onChange={(e) => setTargetWordCount(Number(e.target.value) || 1000)}
            />
          </FormField>
        </div>

        <FormField
          label="Secondary keywords"
          htmlFor="secondaryKeywords"
          hint="Optional. Press Enter or comma after each."
        >
          <ChipInput
            id="secondaryKeywords"
            value={secondaryKeywords}
            onChange={setSecondaryKeywords}
            placeholder="e.g. online tutor, remedial classes, learning gap"
          />
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Search intent" htmlFor="searchIntent">
            <Select id="searchIntent" value={searchIntent} onChange={(e) => setSearchIntent(e.target.value)}>
              {Object.entries(SEARCH_INTENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Category" htmlFor="category" hint="Groups this post in the admin list.">
            <Input
              id="category"
              list="blog-ai-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="General"
            />
            <datalist id="blog-ai-categories">
              {["General", "Guides", "Comparisons", "Local SEO", "Exam prep", "Parents", "Subjects"].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </FormField>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">Business context</h3>
            <p className="text-xs text-muted">
              Used to keep the outline specific to us. Pulled from the site profile — edit for this post only if needed.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setBizEditing((v) => !v)}
            className="gap-1.5"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {bizEditing ? "Done" : "Edit"}
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["businessName", "Business name"],
              ["industry", "Industry"],
              ["city", "Location"],
              ["brandVoice", "Brand voice"],
            ] as const
          ).map(([key, label]) => (
            <FormField key={key} label={label} htmlFor={`biz-${key}`}>
              {bizEditing ? (
                <Input
                  id={`biz-${key}`}
                  value={biz[key]}
                  onChange={(e) => setBiz((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              ) : (
                <p
                  id={`biz-${key}`}
                  className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-muted"
                >
                  {biz[key]}
                </p>
              )}
            </FormField>
          ))}
        </div>
      </Card>

      {error ? (
        <p className="rounded-xl bg-error-soft px-4 py-3 text-sm font-medium text-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSubmit} disabled={!canSubmit} variant="primary-lime" className="gap-2">
          <Sparkles className="h-4 w-4" aria-hidden />
          {submitting ? "Generating outline…" : "Generate outline"}
        </Button>
      </div>
    </div>
  );
}
