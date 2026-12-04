import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SITE_NAME } from "@/lib/seo";

/**
 * Builds the shareable "today's class" PDF: a header block, the AI class
 * notes (light markdown → typeset text), then every whiteboard page as an
 * image. Pure pdf-lib so it runs in any server runtime — no headless browser.
 */

const PAGE_W = 595.28; // A4 portrait, points
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

const INK = rgb(0.07, 0.07, 0.07);
const MUTED = rgb(0.42, 0.42, 0.42);
const ACCENT = rgb(0.48, 0.61, 0.12); // brand lime, darkened for print

export type ClassNotesPdfInput = {
  subjectName: string;
  mentorName: string;
  studentName: string;
  scheduledAt: Date;
  timezone?: string;
  content: string;
  /** Whiteboard pages as PNG/JPEG data URLs, in board order. */
  boardImages: string[];
};

export async function buildClassNotesPdf(input: ClassNotesPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${input.subjectName} — Class Notes`);
  doc.setAuthor(input.mentorName);
  doc.setCreator(SITE_NAME);

  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    mono: await doc.embedFont(StandardFonts.Courier),
  };

  const w = new Writer(doc, fonts);

  // --- Header --------------------------------------------------------------
  w.text(SITE_NAME.toUpperCase(), { font: fonts.bold, size: 9, color: ACCENT });
  w.gap(4);
  w.text(`${input.subjectName} — Class Notes`, { font: fonts.bold, size: 20 });
  w.gap(2);
  const when = input.scheduledAt.toLocaleString("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: input.timezone || "Asia/Kolkata",
  });
  w.text(`${when}`, { size: 10, color: MUTED });
  w.text(`Teacher: ${input.mentorName}   ·   Student: ${input.studentName}`, { size: 10, color: MUTED });
  w.gap(8);
  w.rule();
  w.gap(10);

  // --- Notes body ----------------------------------------------------------
  renderMarkdown(w, input.content);

  // --- Whiteboard pages ----------------------------------------------------
  const images = input.boardImages.filter(Boolean);
  for (let i = 0; i < images.length; i += 1) {
    const embedded = await embedDataUrl(doc, images[i]);
    if (!embedded) continue;
    const page = doc.addPage([PAGE_W, PAGE_H]);
    page.drawText(sanitize(`Whiteboard — page ${i + 1} of ${images.length}`), {
      x: MARGIN,
      y: PAGE_H - MARGIN,
      size: 11,
      font: fonts.bold,
      color: INK,
    });
    const maxW = CONTENT_W;
    const maxH = PAGE_H - MARGIN * 2 - 24;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1.5);
    const dw = embedded.width * scale;
    const dh = embedded.height * scale;
    page.drawImage(embedded, { x: MARGIN + (maxW - dw) / 2, y: PAGE_H - MARGIN - 24 - dh, width: dw, height: dh });
  }

  // --- Footer on every page -----------------------------------------------
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    const label = sanitize(`${SITE_NAME} · ${input.subjectName} · ${index + 1}/${pages.length}`);
    page.drawText(label, { x: MARGIN, y: 24, size: 8, font: fonts.regular, color: MUTED });
  });

  return doc.save();
}

// ---------------------------------------------------------------------------

type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont; mono: PDFFont };
type TextOpts = { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; indent?: number; lineGap?: number };

/** Flowing text cursor that wraps words and adds pages as needed. */
class Writer {
  private page: PDFPage;
  private y: number;

  constructor(
    private readonly doc: PDFDocument,
    private readonly fonts: Fonts,
  ) {
    this.page = doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
  }

  gap(points: number) {
    this.y -= points;
  }

  rule() {
    this.ensure(4);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_W - MARGIN, y: this.y },
      thickness: 0.75,
      color: rgb(0.85, 0.85, 0.85),
    });
  }

  /** Writes a paragraph, wrapping to the content width. `prefix` (a bullet) hangs in the indent. */
  text(raw: string, opts: TextOpts & { prefix?: string } = {}) {
    const font = opts.font ?? this.fonts.regular;
    const size = opts.size ?? 11;
    const color = opts.color ?? INK;
    const indent = opts.indent ?? 0;
    const lineHeight = size * 1.4 + (opts.lineGap ?? 0);
    const maxWidth = CONTENT_W - indent;
    const lines = wrap(sanitize(raw), font, size, maxWidth);

    lines.forEach((line, index) => {
      this.ensure(lineHeight);
      this.y -= lineHeight;
      if (index === 0 && opts.prefix) {
        this.page.drawText(opts.prefix, { x: MARGIN + indent - 12, y: this.y + size * 0.3, size, font: this.fonts.regular, color });
      }
      this.page.drawText(line, { x: MARGIN + indent, y: this.y + size * 0.3, size, font, color });
    });
  }

  private ensure(height: number) {
    if (this.y - height < MARGIN + 20) {
      this.page = this.doc.addPage([PAGE_W, PAGE_H]);
      this.y = PAGE_H - MARGIN;
    }
  }

  get fontSet() {
    return this.fonts;
  }
}

/** Light markdown: headings, bullets, numbered lists, code fences; inline ** / * / ` markers stripped. */
function renderMarkdown(w: Writer, markdown: string) {
  const fonts = w.fontSet;
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inCode = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");

    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      w.gap(4);
      continue;
    }
    if (inCode) {
      w.text(line || " ", { font: fonts.mono, size: 9.5, indent: 12 });
      continue;
    }
    if (!line.trim()) {
      w.gap(6);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      w.gap(4);
      w.rule();
      w.gap(6);
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const size = level === 1 ? 16 : level === 2 ? 14 : 12;
      w.gap(level <= 2 ? 8 : 4);
      w.text(stripInline(heading[2]), { font: fonts.bold, size, color: level <= 2 ? INK : ACCENT });
      w.gap(2);
      continue;
    }

    const bullet = /^(\s*)[-*+•]\s+(.*)$/.exec(line);
    if (bullet) {
      const depth = Math.min(Math.floor(bullet[1].replace(/\t/g, "  ").length / 2), 3);
      w.text(stripInline(bullet[2]), { indent: 16 + depth * 14, prefix: depth === 0 ? "•" : "–" });
      continue;
    }

    const numbered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      const depth = Math.min(Math.floor(numbered[1].length / 2), 3);
      w.text(stripInline(numbered[3]), { indent: 18 + depth * 14, prefix: `${numbered[2]}.` });
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      w.text(stripInline(quote[1]), { font: fonts.italic, indent: 14, color: MUTED });
      continue;
    }

    // A whole-line **bold** paragraph reads as a sub-heading.
    const boldLine = /^\*\*(.+)\*\*:?$/.exec(line.trim());
    if (boldLine) {
      w.text(boldLine[1], { font: fonts.bold });
      continue;
    }

    w.text(stripInline(line.trim()));
  }
}

function stripInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\\\(|\\\)|\\\[|\\\]/g, "")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    // A single word longer than the line — hard-break it.
    let rest = word;
    while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut -= 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    current = rest;
  }
  if (current) lines.push(current);
  return lines;
}

// The standard PDF fonts only cover WinAnsi (Latin-1-ish). Map the maths and
// symbols tutors actually write to readable ASCII; drop anything else rather
// than letting pdf-lib throw on an unencodable glyph.
const SYMBOLS: Record<string, string> = {
  "₹": "Rs.",
  "√": "sqrt",
  "π": "pi",
  "θ": "theta",
  "α": "alpha",
  "β": "beta",
  "γ": "gamma",
  "δ": "delta",
  "Δ": "Delta",
  "λ": "lambda",
  "μ": "mu",
  "σ": "sigma",
  "Σ": "Sum",
  "ω": "omega",
  "Ω": "Ohm",
  "φ": "phi",
  "∞": "infinity",
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "≈": "~",
  "→": "->",
  "←": "<-",
  "⇒": "=>",
  "↔": "<->",
  "∴": "therefore",
  "∵": "because",
  "∠": "angle ",
  "∫": "integral ",
  "∂": "d",
  "∈": " in ",
  "−": "-",
  "⋅": "·",
  "∙": "·",
  "²": "^2",
  "³": "^3",
  "⁴": "^4",
  "ⁿ": "^n",
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
};

const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

function sanitize(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 9) out += "    ";
    else if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (SYMBOLS[ch]) out += SYMBOLS[ch];
    else if (code >= 0x1f000) continue; // emoji
    else out += "?";
  }
  return out;
}

async function embedDataUrl(doc: PDFDocument, dataUrl: string) {
  const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  try {
    return match[1] === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    return null;
  }
}
