import { slugify } from "@/lib/blog/slugify-client";

export type TocItem = { id: string; text: string; level: 2 | 3 };

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Gives every H2/H3 in sanitized post HTML a stable id and returns the
 * table of contents. Runs at render time (the sanitizer strips ids from
 * stored content), so jump links work for every existing post too.
 */
export function addHeadingAnchors(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const used = new Set<string>();

  const out = html.replace(/<(h2|h3)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi, (full, tag: string, attrs: string | undefined, inner: string) => {
    const text = plainText(inner);
    if (!text) return full;
    const base = slugify(text).slice(0, 60) || "section";
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    const level = tag.toLowerCase() === "h2" ? 2 : 3;
    toc.push({ id, text, level });
    const cleanAttrs = (attrs ?? "").replace(/\sid\s*=\s*("[^"]*"|'[^']*')/i, "");
    return `<${tag}${cleanAttrs} id="${id}">${inner}</${tag}>`;
  });

  return { html: out, toc };
}
