// Compact browser-safe markdown -> HTML renderer for the draft review pane's
// live preview only. The authoritative conversion used at publish time lives
// in lib/blog-ai/markdown.ts (server-only, runs through sanitizeBlogHtml) —
// this one just needs to look right while the reviewer reads and edits.

import { LINK_PLACEHOLDER, resolveTargetType } from "@/lib/blog-ai/internalLinks";
import { slugify } from "@/lib/blog/slugify-client";

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Accepts the conventional |---|---| row and looser variants (single dash,
// alignment colons). A row of 2+ pipe-separated cells that are ONLY dashes/
// colons is a separator.
const SEPARATOR_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/;

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** A line that looks like a table row: has a pipe with content on both sides. */
function isTableRow(line: string): boolean {
  return /\S\s*\|\s*\S/.test(line) && !SEPARATOR_ROW.test(line);
}

function inline(text: string): string {
  // Resolve [LINK: anchor -> target] BEFORE HTML-escaping — otherwise `->`
  // becomes `-&gt;` and the placeholder never matches. Turn it into a normal
  // markdown link; the link rule below renders and tints it.
  LINK_PLACEHOLDER.lastIndex = 0;
  let out = text.replace(LINK_PLACEHOLDER, (_m, anchor: string, target: string) => {
    const anchorText = String(anchor).trim();
    const url = resolveTargetType(String(target).trim());
    // No vocabulary match -> render as plain text (matches publish behaviour).
    return url ? `[${anchorText}](${url})` : anchorText;
  });

  out = esc(out);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<strong>${a ?? b}</strong>`);
  out = out.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)|(?<!_)_([^_\n]+)_(?!_)/g, (_m, a, b) => `<em>${a ?? b}</em>`);
  // Internal links (/ or #) get a lime tint so the reviewer can see them;
  // external links open in a new tab.
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, href: string) => {
    const internal = href.startsWith("/") || href.startsWith("#");
    const cls = internal ? ' class="rounded bg-lime-soft/60 px-0.5"' : "";
    const rel = internal ? "" : ' target="_blank" rel="noopener noreferrer"';
    return `<a href="${href}"${cls}${rel}>${label}</a>`;
  });
  return out;
}

export function renderMarkdownPreview(markdown: string): string {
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
      const level = Math.min(heading[1].length, 4);
      const id = slugify(heading[2].replace(/[*_`]/g, ""));
      html.push(`<h${level}${id ? ` id="${id}"` : ""}>${inline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Pipe table: a header row followed by either a |---|---| separator row
    // (GFM) OR just more pipe rows (models often skip the separator).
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
      html.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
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

  return html.join("");
}

/**
 * Wraps every occurrence of each flagged sentence in the rendered HTML with a
 * <mark> carrying the flag type, so the review pane can colour unverified
 * claims and generic phrasing inline. Matching is done on the HTML-escaped
 * text of the sentence; it's a best-effort substring match (the QA model is
 * asked to quote sentences exactly).
 */
export function highlightFlags(
  html: string,
  flags: { text: string; type: "unverified" | "generic" }[],
): string {
  let out = html;
  for (const flag of flags) {
    const needle = esc(flag.text.trim().replace(/\s+/g, " "));
    if (needle.length < 8) continue;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Allow the whitespace in the stored sentence to match any run of
    // whitespace in the rendered HTML.
    const pattern = new RegExp(escaped.replace(/ /g, "\\s+"), "g");
    out = out.replace(pattern, (match) => {
      if (/<mark/.test(match)) return match;
      const cls =
        flag.type === "unverified"
          ? "bg-error-soft text-error rounded px-0.5"
          : "bg-warning-soft text-warning rounded px-0.5";
      return `<mark data-flag="${flag.type}" class="${cls}">${match}</mark>`;
    });
  }
  return out;
}
