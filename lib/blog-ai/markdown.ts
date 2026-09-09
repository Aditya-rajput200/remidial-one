import "server-only";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";
import { slugify } from "@/lib/blog/slugify-client";

/**
 * Markdown helpers for the AI blog pipeline. The pipeline works in markdown
 * end to end (draft storage, review pane, inline editing); only at approve()
 * is the body converted to the sanitized HTML that BlogPost.content /
 * .prose-blog on the public page expect.
 */

// Internal-link resolution moved to lib/blog-ai/internalLinks.ts (client-safe,
// shared with the draft preview). Re-exported here so existing importers of
// this module keep working.
export {
  type InternalLink,
  LINK_PLACEHOLDER,
  resolveTargetType,
  resolveInternalLinks,
  hasUnresolvedLinkPlaceholders,
} from "@/lib/blog-ai/internalLinks";

// --- draft body vs trailing metadata JSON --------------------------------

/**
 * The DRAFT prompt returns the markdown article, then (on a new line) a JSON
 * metadata block. Split them. The JSON is the last balanced `{...}` in the
 * response; everything before it is the article.
 */
export function splitDraftAndMeta(raw: string): { body: string; metaRaw: string | null } {
  const fenced = raw.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```\s*$/i);
  if (fenced) {
    return { body: raw.slice(0, fenced.index).trim(), metaRaw: fenced[1] };
  }
  const lastOpen = raw.lastIndexOf("\n{");
  if (lastOpen !== -1) {
    const candidate = raw.slice(lastOpen + 1).trim();
    if (candidate.startsWith("{") && candidate.endsWith("}")) {
      return { body: raw.slice(0, lastOpen).trim(), metaRaw: candidate };
    }
  }
  return { body: raw.trim(), metaRaw: null };
}

// --- word count --------------------------------------------------------------

/** Counts words in a markdown string, ignoring markup/punctuation-only tokens. */
export function countWords(markdown: string): number {
  return markdown
    .replace(/```[\s\S]*?```/g, " ") // code fences
    .replace(/[#>*_`~|\-]+/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // link text only
    .trim()
    .split(/\s+/)
    .filter((token) => /[A-Za-z0-9]/.test(token)).length;
}

// --- leading H1 ------------------------------------------------------------

/**
 * The public post page renders the title as the page's only <h1>. Strip a
 * leading `# ...` line from the body so we don't emit a second one; return it
 * so callers can fall back to it as the title.
 */
export function extractLeadingH1(markdown: string): { h1: string | null; body: string } {
  const match = markdown.match(/^\s*#\s+(.+?)\s*$/m);
  if (match && markdown.slice(0, match.index ?? 0).trim() === "") {
    return { h1: match[1].trim(), body: markdown.slice((match.index ?? 0) + match[0].length).replace(/^\s*\n/, "") };
  }
  return { h1: null, body: markdown };
}

// --- markdown -> HTML ----------------------------------------------------------

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<strong>${a ?? b}</strong>`);
  out = out.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)|(?<!_)_([^_\n]+)_(?!_)/g, (_m, a, b) => `<em>${a ?? b}</em>`);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, href: string) => {
    const internal = href.startsWith("/") || href.startsWith("#");
    const rel = internal ? "" : ' target="_blank" rel="noopener noreferrer"';
    return `<a href="${href}"${rel}>${label}</a>`;
  });
  return out;
}

const SEPARATOR_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/;

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** A line that looks like a table row: a pipe with content on both sides. */
function isTableRow(line: string): boolean {
  return /\S\s*\|\s*\S/.test(line) && !SEPARATOR_ROW.test(line);
}

/**
 * Converts pipeline markdown to sanitized blog HTML. Heading map matches the
 * public post page: the leading `#` title is expected to have been stripped
 * already (see extractLeadingH1); any remaining `#` folds to h2, `##` -> h2,
 * `###` -> h3, `####`+ -> h4 — the .prose-blog stylesheet only styles h2–h4.
 */
export function markdownToBlogHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const tag = level <= 2 ? "h2" : level === 3 ? "h3" : "h4";
      html.push(`<${tag}>${inline(heading[2])}</${tag}>`);
      i += 1;
      continue;
    }

    const nextIsSep = SEPARATOR_ROW.test(lines[i + 1] ?? "");
    if (isTableRow(line) && (nextIsSep || isTableRow(lines[i + 1] ?? ""))) {
      const head = splitRow(line);
      i += nextIsSep ? 2 : 1;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      html.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      const buf = [quote[1]];
      i += 1;
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      html.push(`<blockquote><p>${buf.map(inline).join("<br />")}</p></blockquote>`);
      continue;
    }

    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (bullet) {
      const items = [bullet[1]];
      i += 1;
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ""));
        i += 1;
      }
      html.push(`<ul>${items.map((it) => `<li>${inline(it)}</li>`).join("")}</ul>`);
      continue;
    }

    const numbered = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (numbered) {
      const items = [numbered[1]];
      i += 1;
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      html.push(`<ol>${items.map((it) => `<li>${inline(it)}</li>`).join("")}</ol>`);
      continue;
    }

    if (/^```/.test(line)) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      html.push(`<pre><code>${escapeHtml(buf.join("\n"))}</code></pre>`);
      continue;
    }

    const buf = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|>\s?|\s*[-*+]\s|\s*\d+\.\s|```)/.test(lines[i]) &&
      !isTableRow(lines[i])
    ) {
      buf.push(lines[i]);
      i += 1;
    }
    html.push(`<p>${buf.map(inline).join(" ")}</p>`);
  }

  // sanitizeBlogHtml strips attributes from headings, so add the anchor `id`
  // (for the in-article Table of Contents) *after* sanitizing.
  return addHeadingIds(sanitizeBlogHtml(html.join("")));
}

/** Adds `id="slug"` to every h2/h3/h4 so `[Section](#slug)` ToC links land. */
function addHeadingIds(html: string): string {
  const used = new Set<string>();
  return html.replace(/<h([234])>([\s\S]*?)<\/h\1>/g, (_full, level: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ");
    let id = slugify(text);
    if (!id) return `<h${level}>${inner}</h${level}>`;
    let n = 2;
    while (used.has(id)) id = `${slugify(text)}-${n++}`;
    used.add(id);
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
}

/**
 * A short plain-text excerpt (for BlogPost.excerpt) from the markdown body —
 * first real paragraph, collapsed and clipped to ~300 chars.
 */
export function excerptFromMarkdown(markdown: string, max = 300): string {
  const para = markdown
    .replace(/```[\s\S]*?```/g, "")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith("#") && !/^[-*+>|]/.test(block));
  if (!para) return "";
  const text = para
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
