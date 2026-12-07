"use client";

import { useLayoutEffect, useRef, useState, type ClipboardEvent } from "react";
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Quote,
  Code,
  Link2,
  ImageUp,
  Table,
  Undo2,
  Redo2,
  Eye,
  Pencil,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Smile,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";
import { looksLikeMarkdown, markdownLiteToHtml } from "@/lib/blog/markdown-lite";
import { toast } from "@/lib/toast";
import { sanitizeEmailHtml } from "@/lib/communication/emailLayout";

type ToolbarAction = {
  icon: typeof Bold;
  label: string;
  command: string;
  arg?: string;
};

const ACTIONS: ToolbarAction[] = [
  { icon: Bold, label: "Bold", command: "bold" },
  { icon: Italic, label: "Italic", command: "italic" },
  { icon: Underline, label: "Underline", command: "underline" },
  { icon: Heading2, label: "Heading 2", command: "formatBlock", arg: "h2" },
  { icon: Heading3, label: "Heading 3", command: "formatBlock", arg: "h3" },
  { icon: Heading4, label: "Heading 4", command: "formatBlock", arg: "h4" },
  { icon: List, label: "Bullet list", command: "insertUnorderedList" },
  { icon: ListOrdered, label: "Numbered list", command: "insertOrderedList" },
  { icon: Quote, label: "Quote", command: "formatBlock", arg: "blockquote" },
  { icon: Code, label: "Code", command: "formatBlock", arg: "pre" },
  { icon: AlignLeft, label: "Align left", command: "justifyLeft" },
  { icon: AlignCenter, label: "Align center", command: "justifyCenter" },
  { icon: AlignRight, label: "Align right", command: "justifyRight" },
  { icon: Undo2, label: "Undo", command: "undo" },
  { icon: Redo2, label: "Redo", command: "redo" },
];

const EDITOR_EMOJIS = [0x1f600, 0x1f642, 0x1f60a, 0x1f44b, 0x1f44d, 0x1f64f, 0x1f389, 0x1f4da, 0x1f4cc, 0x1f4c5, 0x1f31f, 0x2764, 0x1f525, 0x2705, 0x1f680, 0x1f4ac].map((code) => String.fromCodePoint(code));

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Start writing…",
  uploadUrl = "/api/admin/blog/upload",
  preserveEmailHtml = false,
}: {
  value: string;
  onChange: (html: string) => void;
  /** Writer studio passes /api/writer/upload. */
  uploadUrl?: string;
  placeholder?: string;
  /** Email templates preserve safe inline alignment and spacing styles. */
  preserveEmailHtml?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [uploading, setUploading] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  // What the DOM currently holds, as far as React knows. Starts as null —
  // NOT `value` — so the first run below always writes the saved content
  // into the (initially empty) contentEditable. Seeding it with `value` made
  // the edit page open blank for existing posts, and the next keystroke
  // would then autosave just that keystroke over the whole article.
  const lastEmitted = useRef<string | null>(null);

  // Only push `value` into the DOM when it changed from outside this editor
  // (first load, or a post loaded into the form) — never on every
  // keystroke, which would fight the browser's own cursor position.
  // Layout effect: the content is in place before the first paint.
  useLayoutEffect(() => {
    if (editorRef.current && value !== lastEmitted.current) {
      editorRef.current.innerHTML = value;
      lastEmitted.current = value;
    }
  }, [value]);

  function emit() {
    if (!editorRef.current) return;
    const html = preserveEmailHtml ? sanitizeEmailHtml(editorRef.current.innerHTML) : sanitizeBlogHtml(editorRef.current.innerHTML);
    lastEmitted.current = html;
    onChange(html);
  }

  function exec(command: string, arg?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  }

  function insertEmoji(emoji: string) {
    editorRef.current?.focus();
    document.execCommand("insertText", false, emoji);
    emit();
    setEmojiPickerOpen(false);
  }

  // Pasting from ChatGPT, Google Docs, or Word puts real HTML on the
  // clipboard (real <h1>–<h3>, <strong>, <ul> tags) — the browser's default
  // paste would carry that straight through, but also every inline style,
  // class, and wrapper span those tools add. Sanitizing it through the same
  // allowlist used on save keeps the structure (headings become h2–h4 since
  // the post title owns the page's one <h1> — see sanitizeBlogHtml) while
  // dropping the mess. If the clipboard has no HTML — e.g. markdown copied
  // from a plain-text view or a .md file — fall back to a small Markdown
  // parser so "# ", "**bold**", and "- item" become real formatting instead
  // of landing as literal characters.
  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    if (!html && !text) return;

    event.preventDefault();
    const clean = html
      ? preserveEmailHtml ? sanitizeEmailHtml(html) : sanitizeBlogHtml(html)
      : looksLikeMarkdown(text)
        ? preserveEmailHtml ? sanitizeEmailHtml(markdownLiteToHtml(text)) : sanitizeBlogHtml(markdownLiteToHtml(text))
        : "";

    if (clean) {
      document.execCommand("insertHTML", false, clean);
    } else {
      document.execCommand("insertText", false, text);
    }
    emit();
  }

  async function insertImage(file: File) {
    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch(uploadUrl, { method: "POST", body: formData });
    const body = await response.json().catch(() => ({}));
    setUploading(false);
    if (!response.ok || !body.url) {
      toast.error(body?.error ?? "Could not upload the image.");
      return;
    }
    exec("insertImage", body.url);
  }

  function handleLink() {
    const url = window.prompt("Link URL");
    if (url) exec("createLink", url);
  }

  function insertTable() {
    const header = "<th>Header</th>".repeat(3);
    const row = "<td>Cell</td>".repeat(3);
    exec(
      "insertHTML",
      `<table><thead><tr>${header}</tr></thead><tbody><tr>${row}</tr><tr>${row}</tr></tbody></table><p><br></p>`
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1 rounded-t-xl border border-b-0 border-border bg-surface p-2">
        {ACTIONS.map((action) => (
          <button
            key={action.label}
            type="button"
            title={action.label}
            aria-label={action.label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec(action.command, action.arg)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-white hover:text-ink"
          >
            <action.icon className="h-4 w-4" aria-hidden />
          </button>
        ))}
        <div className="relative">
          <button
            type="button"
            title="Insert emoji"
            aria-label="Insert emoji"
            aria-expanded={emojiPickerOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setEmojiPickerOpen((open) => !open)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-white hover:text-ink"
          >
            <Smile className="h-4 w-4" aria-hidden />
          </button>
          {emojiPickerOpen ? (
            <div className="absolute left-0 top-full z-20 mt-2 grid w-64 grid-cols-8 gap-1 rounded-xl border border-border bg-white p-2 shadow-xl">
              {EDITOR_EMOJIS.map((emoji) => (
                <button key={emoji} type="button" aria-label={`Insert ${emoji}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insertEmoji(emoji)} className="rounded-lg p-1.5 text-xl hover:bg-surface">
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          title="Link"
          aria-label="Link"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleLink}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-white hover:text-ink"
        >
          <Link2 className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          title="Insert table"
          aria-label="Insert table"
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertTable}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-white hover:text-ink"
        >
          <Table className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          title="Insert image"
          aria-label="Insert image"
          disabled={uploading}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileInputRef.current?.click()}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-white hover:text-ink disabled:opacity-50"
        >
          <ImageUp className="h-4 w-4" aria-hidden />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) insertImage(file);
          }}
        />

        <div className="ml-auto flex items-center gap-1 rounded-lg bg-white p-1">
          <button
            type="button"
            onClick={() => setMode("edit")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              mode === "edit" ? "bg-ink text-white" : "text-muted hover:text-ink"
            )}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              mode === "preview" ? "bg-ink text-white" : "text-muted hover:text-ink"
            )}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden />
            Preview
          </button>
        </div>
      </div>
      {value.includes("\uFFFD") ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Some emoji in this saved message were already replaced by a missing-character symbol. Delete that symbol and insert the emoji again with the picker.</p> : null}

      <div
        ref={editorRef}
        contentEditable={mode === "edit"}
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        className={cn(
          "prose-blog min-h-[320px] rounded-b-xl border border-border bg-white px-4 py-3 text-[15px] text-ink focus:outline-none",
          mode === "preview" && "cursor-default"
        )}
        style={{ display: mode === "edit" ? "block" : "none" }}
      />
      {mode === "preview" ? (
        <div
          className="prose-blog min-h-[320px] rounded-b-xl border border-border bg-white px-4 py-3 text-[15px] text-ink"
          style={{ fontFamily: 'Arial, Helvetica, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }}
          dangerouslySetInnerHTML={{ __html: value || `<p class="text-muted-2">${placeholder}</p>` }}
        />
      ) : null}
    </div>
  );
}
