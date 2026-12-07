"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { BlogCoverUploader } from "@/components/admin/BlogCoverUploader";
import { HeadlineHints } from "@/components/blog/HeadlineHints";
import { slugify } from "@/lib/blog/slugify-client";
import { useSession } from "@/lib/auth/SessionProvider";
import { toast } from "@/lib/toast";
import { invalidateApi } from "@/lib/client/apiCache";

export type BlogPostFormValue = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  category: string | null;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  videoUrl: string | null;
  videoSummary: string | null;
  videoThumbnailUrl: string | null;
  status: BlogPostStatus;
};

export type BlogPostStatus = "DRAFT" | "PUBLISHED" | "IN_REVIEW" | "CHANGES_REQUESTED";

/**
 * The same editor serves the admin CMS and the guest-writer studio (/write).
 * Mode only changes the endpoints and the action buttons:
 *  - admin:  Save / Publish, plus "Request changes" on a writer's submission
 *  - writer: Save draft / Submit for review (or Publish for trusted writers)
 */
type EditorMode = "admin" | "writer";

const MODE_CONFIG: Record<
  EditorMode,
  { api: string; upload: string; list: string; edit: (id: string) => string }
> = {
  admin: {
    api: "/api/admin/blog",
    upload: "/api/admin/blog/upload",
    list: "/admin/blog",
    edit: (id) => `/admin/blog/${id}/edit`,
  },
  writer: {
    api: "/api/writer/posts",
    upload: "/api/writer/upload",
    list: "/write/posts",
    edit: (id) => `/write/posts/${id}`,
  },
};

const EMPTY: BlogPostFormValue = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  coverImageUrl: null,
  category: null,
  tags: [],
  seoTitle: null,
  seoDescription: null,
  videoUrl: null,
  videoSummary: null,
  videoThumbnailUrl: null,
  status: "DRAFT",
};

const AUTOSAVE_DELAY_MS = 2000;

// Status is intentionally left out — autosave must never flip a draft to
// published or a published post back to draft.
function buildAutosavePayload(v: BlogPostFormValue) {
  return {
    title: v.title,
    slug: v.slug,
    excerpt: v.excerpt,
    content: v.content,
    coverImageUrl: v.coverImageUrl,
    category: v.category,
    tags: v.tags,
    seoTitle: v.seoTitle,
    seoDescription: v.seoDescription,
    videoUrl: v.videoUrl,
    videoSummary: v.videoSummary,
    videoThumbnailUrl: v.videoThumbnailUrl,
  };
}

export function BlogEditor({
  initial,
  mode = "admin",
  trustedWriter = false,
}: {
  initial?: BlogPostFormValue;
  mode?: EditorMode;
  /** Writer mode: trusted writers publish without editor review. */
  trustedWriter?: boolean;
}) {
  const router = useRouter();
  const { session } = useSession();
  const config = MODE_CONFIG[mode];
  const canPublish =
    mode === "writer" ? trustedWriter : session?.role === "super_admin" || session?.role === "content_manager";
  // Admin looking at a guest writer's submission.
  const reviewingSubmission = mode === "admin" && initial?.status === "IN_REVIEW";
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesNote, setChangesNote] = useState("");

  const [value, setValue] = useState<BlogPostFormValue>(initial ?? EMPTY);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [tagInput, setTagInput] = useState("");
  const [seoOpen, setSeoOpen] = useState(false);
  const [saving, setSaving] = useState<"draft" | "publish" | "submit" | "changes" | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const lastSavedRef = useRef(JSON.stringify(buildAutosavePayload(initial ?? EMPTY)));
  const skipNextAutosaveRef = useRef(true);

  function update<K extends keyof BlogPostFormValue>(key: K, val: BlogPostFormValue[K]) {
    setValue((prev) => ({ ...prev, [key]: val }));
  }

  useEffect(() => {
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    if (saving) return; // a manual save is in flight — let it win

    const timer = setTimeout(async () => {
      if (!value.title.trim() || !value.excerpt.trim() || !value.content.trim()) return;

      const payload = buildAutosavePayload(value);
      const snapshot = JSON.stringify(payload);
      if (snapshot === lastSavedRef.current) return;

      setAutosaveStatus("saving");
      try {
        const endpoint = value.id ? `${config.api}/${value.id}` : config.api;
        const method = value.id ? "PATCH" : "POST";
        const res = await fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          setAutosaveStatus("error");
          return;
        }
        const body = await res.json();
        lastSavedRef.current = snapshot;
        setAutosaveStatus("saved");
        // Cached copies of this post (and the list) are now stale — without
        // this, reopening the post could load the pre-autosave version from
        // the client cache and the next edit would save it back over this.
        invalidateApi(config.api);
        if (!value.id && body?.post?.id) {
          skipNextAutosaveRef.current = true;
          setValue((prev) => ({ ...prev, id: body.post.id, slug: body.post.slug }));
          router.replace(config.edit(body.post.id));
        } else if (body?.post?.slug && body.post.slug !== value.slug) {
          skipNextAutosaveRef.current = true;
          setValue((prev) => ({ ...prev, slug: body.post.slug }));
        }
      } catch {
        setAutosaveStatus("error");
      }
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, saving]);

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (JSON.stringify(buildAutosavePayload(value)) === lastSavedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [value]);

  function handleTitleChange(title: string) {
    update("title", title);
    if (!slugTouched) update("slug", slugify(title));
  }

  function addTag(raw: string) {
    const tag = raw.trim();
    if (!tag || value.tags.includes(tag)) return;
    update("tags", [...value.tags, tag]);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagInput);
      setTagInput("");
    } else if (event.key === "Backspace" && !tagInput && value.tags.length) {
      update("tags", value.tags.slice(0, -1));
    }
  }

  // `status: null` saves content without changing the status (e.g. an
  // editor fixing typos in a submission that is still awaiting review).
  async function handleSave(status: BlogPostStatus | null, reviewNote?: string) {
    if (!value.title.trim() || !value.excerpt.trim() || !value.content.trim()) {
      toast.error("Title, excerpt, and content are required.");
      return;
    }

    setSaving(
      status === "PUBLISHED"
        ? "publish"
        : status === "IN_REVIEW"
          ? "submit"
          : status === "CHANGES_REQUESTED"
            ? "changes"
            : "draft",
    );

    const payload = {
      ...buildAutosavePayload(value),
      ...(status ? { status } : {}),
      ...(reviewNote ? { reviewNote } : {}),
    };
    const endpoint = value.id ? `${config.api}/${value.id}` : config.api;
    const method = value.id ? "PATCH" : "POST";

    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(null);

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const detail = body?.issues?.[0]?.message;
      toast.error(detail ?? body?.error ?? "Could not save post.");
      return;
    }

    toast.success(
      status === "PUBLISHED"
        ? "Post published"
        : status === "IN_REVIEW"
          ? "Submitted for review. You'll be notified when an editor responds."
          : status === "CHANGES_REQUESTED"
            ? "Sent back to the writer"
            : "Saved",
    );
    invalidateApi(config.api);
    router.push(config.list);
    router.refresh();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Saving never silently pulls a submission or a live post back to draft.
        handleSave(value.id && value.status !== "DRAFT" ? null : "DRAFT");
      }}
      className="flex flex-col gap-6"
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex flex-col gap-5">
              <FormField label="Title" htmlFor="post-title">
                <Input
                  id="post-title"
                  value={value.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Five Habits of Students Who Close Learning Gaps Fast"
                  required
                />
                <HeadlineHints title={value.title} />
              </FormField>
              <FormField label="URL slug" htmlFor="post-slug" hint={`/blog/${value.slug || "your-post-slug"}`}>
                <Input
                  id="post-slug"
                  value={value.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    update("slug", slugify(e.target.value));
                  }}
                  placeholder="your-post-slug"
                />
              </FormField>
              <FormField label="Quick answer / excerpt" htmlFor="post-excerpt" hint="Answer the article’s main question in the first sentence. This appears near the top of the article and on blog listings.">
                <Textarea
                  id="post-excerpt"
                  value={value.excerpt}
                  onChange={(e) => update("excerpt", e.target.value)}
                  rows={3}
                  maxLength={400}
                  required
                />
              </FormField>
            </div>
          </Card>

          <Card>
            <label className="mb-1 block text-sm font-medium text-ink">Content</label>
            <p className="mb-2 text-xs leading-relaxed text-muted">
              Paste directly from ChatGPT, Google Docs, or a Markdown file — headings, bold, and
              lists carry over automatically. Since the post title is already the page&apos;s H1,
              any H1 in pasted content becomes an H2 here.
            </p>
            <RichTextEditor
              value={value.content}
              onChange={(html) => update("content", html)}
              uploadUrl={config.upload}
            />
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <BlogCoverUploader
              coverImageUrl={value.coverImageUrl}
              onChange={(url) => update("coverImageUrl", url)}
              uploadUrl={config.upload}
            />
          </Card>

          <Card>
            <div className="flex flex-col gap-5">
              <FormField label="Category" htmlFor="post-category">
                <Input
                  id="post-category"
                  value={value.category ?? ""}
                  onChange={(e) => update("category", e.target.value || null)}
                  placeholder="e.g. Study Tips"
                />
              </FormField>
              <FormField label="Tags" htmlFor="post-tags" hint="Press Enter or comma to add.">
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-white p-2">
                  {value.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => update("tags", value.tags.filter((t) => t !== tag))}
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </span>
                  ))}
                  <input
                    id="post-tags"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    onBlur={() => {
                      addTag(tagInput);
                      setTagInput("");
                    }}
                    placeholder={value.tags.length ? "" : "e.g. remedial-learning"}
                    className="min-w-[8ch] flex-1 border-none bg-transparent px-1 py-1 text-sm text-ink outline-none"
                  />
                </div>
              </FormField>
            </div>
          </Card>

          <Card>
            <button
              type="button"
              onClick={() => setSeoOpen((v) => !v)}
              className="flex w-full items-center justify-between text-sm font-medium text-ink"
            >
              SEO settings
              {seoOpen ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
            </button>
            {seoOpen ? (
              <div className="mt-4 flex flex-col gap-4">
                <FormField
                  label="SEO title"
                  htmlFor="post-seo-title"
                  hint={`${(value.seoTitle ?? "").length}/70`}
                >
                  <Input
                    id="post-seo-title"
                    value={value.seoTitle ?? ""}
                    onChange={(e) => update("seoTitle", e.target.value || null)}
                    maxLength={70}
                    placeholder="Defaults to the post title"
                  />
                </FormField>
                <FormField
                  label="SEO description"
                  htmlFor="post-seo-description"
                  hint={`${(value.seoDescription ?? "").length}/160`}
                >
                  <Textarea
                    id="post-seo-description"
                    value={value.seoDescription ?? ""}
                    onChange={(e) => update("seoDescription", e.target.value || null)}
                    maxLength={160}
                    rows={3}
                    placeholder="Defaults to the excerpt"
                  />
                </FormField>
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-sm font-semibold text-ink">Related video</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">Embed a YouTube video or public Instagram post/reel alongside the article.</p>
              </div>
              <FormField label="YouTube or Instagram URL" htmlFor="post-video-url">
                <Input
                  id="post-video-url"
                  type="url"
                  value={value.videoUrl ?? ""}
                  onChange={(e) => update("videoUrl", e.target.value || null)}
                  placeholder="https://youtu.be/... or instagram.com/reel/..."
                />
              </FormField>
              <FormField label="Video summary" htmlFor="post-video-summary" hint="Shown beside the video and included in video search metadata.">
                <Textarea
                  id="post-video-summary"
                  value={value.videoSummary ?? ""}
                  onChange={(e) => update("videoSummary", e.target.value || null)}
                  rows={4}
                  maxLength={3000}
                  placeholder="What does this video explain? Add useful context for readers."
                />
              </FormField>
              <FormField label="Thumbnail image URL" htmlFor="post-video-thumbnail" hint="Optional. YouTube thumbnails load automatically; use this for Instagram videos if you have a thumbnail image.">
                <Input
                  id="post-video-thumbnail"
                  type="url"
                  value={value.videoThumbnailUrl ?? ""}
                  onChange={(e) => update("videoThumbnailUrl", e.target.value || null)}
                  placeholder="https://.../video-thumbnail.jpg"
                />
              </FormField>
            </div>
          </Card>
        </div>
      </div>

      {changesOpen ? (
        <Card className="border-amber-300 bg-amber-50/60">
          <FormField
            label="What should the writer change?"
            htmlFor="review-note"
            hint="The writer sees this note in their studio and gets it by email."
          >
            <Textarea
              id="review-note"
              value={changesNote}
              onChange={(e) => setChangesNote(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="e.g. Add a worked example for Q3, cite the 2025 CBSE sample paper, and tighten the intro."
            />
          </FormField>
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary-black"
              disabled={saving !== null || changesNote.trim().length < 5}
              onClick={() => handleSave("CHANGES_REQUESTED", changesNote.trim())}
            >
              {saving === "changes" ? "Sending…" : "Send back to writer"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setChangesOpen(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button type="submit" variant="secondary-outline" disabled={saving !== null}>
          {saving === "draft" ? "Saving…" : value.id && value.status !== "DRAFT" ? "Save changes" : "Save Draft"}
        </Button>
        {mode === "writer" && !canPublish && value.status !== "IN_REVIEW" && value.status !== "PUBLISHED" ? (
          <Button
            type="button"
            variant="primary-lime"
            disabled={saving !== null}
            onClick={() => handleSave("IN_REVIEW")}
          >
            {saving === "submit" ? "Submitting…" : "Submit for review"}
          </Button>
        ) : null}
        {reviewingSubmission && canPublish && !changesOpen ? (
          <Button
            type="button"
            variant="secondary-outline"
            disabled={saving !== null}
            onClick={() => setChangesOpen(true)}
          >
            Request changes
          </Button>
        ) : null}
        {mode === "admin" && value.id && value.status === "PUBLISHED" ? (
          <Button type="button" variant="ghost" disabled={saving !== null} onClick={() => handleSave("DRAFT")}>
            Unpublish
          </Button>
        ) : null}
        {canPublish && value.status !== "PUBLISHED" ? (
          <Button
            type="button"
            variant="primary-lime"
            disabled={saving !== null}
            onClick={() => handleSave("PUBLISHED")}
          >
            {saving === "publish" ? "Publishing…" : "Publish"}
          </Button>
        ) : null}
        {autosaveStatus === "saving" ? (
          <p className="text-xs text-muted">Saving…</p>
        ) : autosaveStatus === "saved" ? (
          <p className="text-xs text-muted">All changes saved</p>
        ) : autosaveStatus === "error" ? (
          <p className="text-xs font-medium text-error">Autosave failed — your changes aren&apos;t saved yet</p>
        ) : null}
      </div>
    </form>
  );
}
