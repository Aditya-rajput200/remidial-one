"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, ImageUp, Loader2, Plus, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { AuthorBox } from "@/components/blog/AuthorBox";
import { writerSocialLinks, type Byline } from "@/lib/blog/byline";
import { profileChecks, profileScore } from "@/lib/writers/completeness";
import { invalidateApi } from "@/lib/client/apiCache";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";

export type WriterProfileValue = {
  displayName: string;
  headline: string;
  bio: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  organization: string | null;
  location: string | null;
  yearsExperience: number | null;
  expertise: string[];
  credentials: string[];
  websiteUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  instagramUrl: string | null;
  motivation: string | null;
  sampleWorkUrl: string | null;
};

const LINK_FIELDS: { key: keyof WriterProfileValue; label: string; placeholder: string }[] = [
  { key: "linkedinUrl", label: "LinkedIn", placeholder: "https://www.linkedin.com/in/your-name" },
  { key: "websiteUrl", label: "Website / portfolio", placeholder: "https://…" },
  { key: "twitterUrl", label: "X (Twitter)", placeholder: "https://x.com/handle" },
  { key: "youtubeUrl", label: "YouTube", placeholder: "https://youtube.com/@channel" },
  { key: "instagramUrl", label: "Instagram", placeholder: "https://instagram.com/handle" },
];

function emptyValue(name: string, avatarUrl: string | null): WriterProfileValue {
  return {
    displayName: name,
    headline: "",
    bio: "",
    avatarUrl,
    jobTitle: null,
    organization: null,
    location: null,
    yearsExperience: null,
    expertise: [],
    credentials: [],
    websiteUrl: null,
    linkedinUrl: null,
    twitterUrl: null,
    youtubeUrl: null,
    instagramUrl: null,
    motivation: null,
    sampleWorkUrl: null,
  };
}

function ChipInput({
  id,
  values,
  onChange,
  placeholder,
  max,
}: {
  id: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max: number;
}) {
  const [draft, setDraft] = useState("");
  function add(raw: string) {
    const v = raw.trim();
    if (!v || values.includes(v) || values.length >= max) return;
    onChange([...values, v]);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
      setDraft("");
    } else if (e.key === "Backspace" && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  }
  return (
    <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-white p-2">
      {values.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink">
          {v}
          <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`}>
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          add(draft);
          setDraft("");
        }}
        placeholder={values.length ? "" : placeholder}
        className="min-w-[10ch] flex-1 border-none bg-transparent px-1 py-1 text-sm text-ink outline-none"
      />
    </div>
  );
}

export function WriterProfileForm({
  mode,
  initial,
  account,
}: {
  /** apply: first application or re-application. edit: approved writer's public profile. */
  mode: "apply" | "edit";
  initial: Partial<WriterProfileValue> | null;
  account: { name: string; avatarUrl: string | null };
}) {
  const router = useRouter();
  const [value, setValue] = useState<WriterProfileValue>({
    ...emptyValue(account.name, account.avatarUrl),
    ...(initial ?? {}),
  } as WriterProfileValue);
  const [newCredential, setNewCredential] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof WriterProfileValue>(key: K, v: WriterProfileValue[K]) {
    setValue((prev) => ({ ...prev, [key]: v }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function uploadPhoto(file: File) {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/writer/upload", { method: "POST", body: form });
    const body = await res.json().catch(() => ({}));
    setUploading(false);
    if (!res.ok || !body.url) {
      toast.error(body?.error ?? "Could not upload the photo.");
      return;
    }
    update("avatarUrl", body.url);
  }

  function addCredential() {
    const v = newCredential.trim();
    if (v.length < 3 || value.credentials.includes(v) || value.credentials.length >= 10) return;
    update("credentials", [...value.credentials, v]);
    setNewCredential("");
  }

  async function submit() {
    setSaving(true);
    const res = await fetch("/api/writer/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
    const body = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      const issues = (body?.issues ?? []) as { path: (string | number)[]; message: string }[];
      if (issues.length) {
        setErrors(Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message])));
        toast.error(issues[0].message);
      } else {
        toast.error(body?.error ?? "Could not save your profile.");
      }
      return;
    }
    invalidateApi("/api/writer");
    if (mode === "apply") {
      toast.success(body.submitted ? "Application submitted — we'll email you once it's reviewed." : "Application updated");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      toast.success("Profile saved — it's live on your author page");
    }
    router.refresh();
  }

  const checks = profileChecks(value);
  const score = profileScore(value);
  const preview: Byline = {
    kind: "writer",
    name: value.displayName || account.name,
    path: null,
    avatarUrl: value.avatarUrl,
    headline: value.headline || "Your headline",
    bio: value.bio || "Your intro appears here.",
    jobTitle: value.jobTitle,
    organization: value.organization,
    location: value.location,
    yearsExperience: value.yearsExperience,
    expertise: value.expertise,
    credentials: value.credentials,
    links: writerSocialLinks(value),
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      <div className="flex flex-col gap-5">
        <Card>
          <h2 className="text-base font-semibold text-ink">Who you are</h2>
          <p className="mt-1 text-sm text-muted">This becomes your public author bio on every article you write.</p>
          <div className="mt-5 flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-border bg-surface">
                {value.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={value.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary-outline"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImageUp className="h-4 w-4" aria-hidden />}
                    Upload photo
                  </Button>
                  {account.avatarUrl && value.avatarUrl !== account.avatarUrl ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => update("avatarUrl", account.avatarUrl)}>
                      Use Google photo
                    </Button>
                  ) : null}
                </div>
                <p className="text-xs text-muted">A clear, friendly headshot. PNG/JPEG/WebP, up to 5MB.</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadPhoto(f);
                  e.target.value = "";
                }}
              />
            </div>

            <FormField label="Full name (as it should appear on articles)" htmlFor="w-name" error={errors.displayName}>
              <Input id="w-name" value={value.displayName} onChange={(e) => update("displayName", e.target.value)} maxLength={80} required />
            </FormField>
            <FormField
              label="Headline"
              htmlFor="w-headline"
              error={errors.headline}
              hint={`${value.headline.length}/140 · e.g. “Maths teacher · 9 years teaching CBSE Class 9–12”`}
            >
              <Input id="w-headline" value={value.headline} onChange={(e) => update("headline", e.target.value)} maxLength={140} required />
            </FormField>
            <FormField
              label="Intro"
              htmlFor="w-bio"
              error={errors.bio}
              hint={`${value.bio.length}/2000 · Your teaching or subject experience, who you've helped, and why you write. First person is fine.`}
            >
              <Textarea id="w-bio" value={value.bio} onChange={(e) => update("bio", e.target.value)} rows={7} maxLength={2000} required />
            </FormField>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-ink">Experience &amp; expertise</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <FormField label="Current role" htmlFor="w-job" error={errors.jobTitle}>
              <Input
                id="w-job"
                value={value.jobTitle ?? ""}
                onChange={(e) => update("jobTitle", e.target.value || null)}
                placeholder="e.g. Senior Chemistry Teacher"
                maxLength={80}
              />
            </FormField>
            <FormField label="School / organization" htmlFor="w-org" error={errors.organization}>
              <Input
                id="w-org"
                value={value.organization ?? ""}
                onChange={(e) => update("organization", e.target.value || null)}
                placeholder="e.g. Delhi Public School"
                maxLength={120}
              />
            </FormField>
            <FormField label="Years of experience" htmlFor="w-years" error={errors.yearsExperience}>
              <Input
                id="w-years"
                type="number"
                min={0}
                max={60}
                value={value.yearsExperience ?? ""}
                onChange={(e) => update("yearsExperience", e.target.value === "" ? null : Number(e.target.value))}
              />
            </FormField>
            <FormField label="City / country" htmlFor="w-loc" error={errors.location}>
              <Input
                id="w-loc"
                value={value.location ?? ""}
                onChange={(e) => update("location", e.target.value || null)}
                placeholder="e.g. Pune, India"
                maxLength={80}
              />
            </FormField>
          </div>
          <div className="mt-5 flex flex-col gap-5">
            <FormField label="Topics you write about" htmlFor="w-expertise" error={errors.expertise} hint="Press Enter after each. e.g. CBSE Class 10 Maths, JEE Physics, Study habits">
              <ChipInput
                id="w-expertise"
                values={value.expertise}
                onChange={(v) => update("expertise", v)}
                placeholder="Add a subject or topic"
                max={12}
              />
            </FormField>
            <FormField
              label="Qualifications & certifications"
              htmlFor="w-cred"
              error={errors.credentials}
              hint="One per line, with institution and year, e.g. “M.Sc. Physics, IIT Bombay (2015)” or “B.Ed., University of Mumbai”."
            >
              <div className="flex flex-col gap-2">
                {value.credentials.map((c) => (
                  <div key={c} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-sm">
                    <span>{c}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${c}`}
                      onClick={() => update("credentials", value.credentials.filter((x) => x !== c))}
                      className="text-muted hover:text-error"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input
                    id="w-cred"
                    value={newCredential}
                    onChange={(e) => setNewCredential(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCredential();
                      }
                    }}
                    maxLength={160}
                    placeholder="Add a qualification"
                  />
                  <Button type="button" variant="secondary-outline" onClick={addCredential} aria-label="Add qualification">
                    <Plus className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
            </FormField>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-ink">Where readers can verify you</h2>
          <p className="mt-1 text-sm text-muted">Public profiles linked from your author page. LinkedIn helps most.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {LINK_FIELDS.map((f) => (
              <FormField key={f.key} label={f.label} htmlFor={`w-${f.key}`} error={errors[f.key]}>
                <Input
                  id={`w-${f.key}`}
                  type="url"
                  value={(value[f.key] as string | null) ?? ""}
                  onChange={(e) => update(f.key, (e.target.value || null) as never)}
                  placeholder={f.placeholder}
                />
              </FormField>
            ))}
          </div>
        </Card>

        {mode === "apply" ? (
          <Card>
            <h2 className="text-base font-semibold text-ink">Your application</h2>
            <p className="mt-1 text-sm text-muted">Only our editors see this.</p>
            <div className="mt-5 flex flex-col gap-5">
              <FormField label="Why do you want to write for Remedial One?" htmlFor="w-motivation" error={errors.motivation}>
                <Textarea
                  id="w-motivation"
                  value={value.motivation ?? ""}
                  onChange={(e) => update("motivation", e.target.value || null)}
                  rows={4}
                  maxLength={1500}
                  placeholder="Topics you'd like to cover, who you want to help, anything you've written before…"
                />
              </FormField>
              <FormField label="Link to a writing sample (optional)" htmlFor="w-sample" error={errors.sampleWorkUrl}>
                <Input
                  id="w-sample"
                  type="url"
                  value={value.sampleWorkUrl ?? ""}
                  onChange={(e) => update("sampleWorkUrl", e.target.value || null)}
                  placeholder="https://…"
                />
              </FormField>
            </div>
          </Card>
        ) : null}

        <div className="flex items-center gap-3">
          <Button type="submit" variant="primary-lime" disabled={saving || uploading}>
            {saving ? "Saving…" : mode === "apply" ? (initial ? "Update application" : "Submit application") : "Save profile"}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-ink">Author trust score</h2>
            <span className={cn("text-2xl font-semibold", score >= 75 ? "text-success" : "text-ink")}>{score}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${score}%` }} />
          </div>
          <ul className="mt-4 flex flex-col gap-2.5">
            {checks.map((c) => (
              <li key={c.key} className="flex gap-2 text-sm">
                {c.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-2" aria-hidden />
                )}
                <span>
                  <span className={cn("font-medium", c.done ? "text-ink" : "text-ink/80")}>{c.label}</span>
                  {!c.done ? <span className="block text-xs text-muted">{c.why}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <div>
          <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-2">Preview on articles</p>
          <div className="[&>section]:mt-0">
            <AuthorBox byline={preview} />
          </div>
        </div>
      </div>
    </form>
  );
}
