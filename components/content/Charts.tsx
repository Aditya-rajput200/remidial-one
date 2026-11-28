import { ArrowDown, ArrowRight } from "lucide-react";
import type { CurriculumEntry } from "@/lib/content/curriculum";
import { cn } from "@/lib/cn";

// Server-rendered figures for the content-heavy SEO pages. Everything is plain
// HTML (a semantic <table> styled as a bar chart, ordered lists styled as flow
// diagrams), so the data is crawlable, readable by screen readers and by AI
// answer engines, needs no client JS and can't shift layout.
//
// Colour: one hue (lime-deep #248900, 4.2:1 on the track) because every chart
// here shows a single measure — magnitude, never identity. Values are printed
// in ink beside each bar; the colour is never the only carrier of meaning.

function Figure({
  title,
  caption,
  sourceUrl,
  sourceLabel,
  children,
  className,
}: {
  title: string;
  caption?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("min-w-0 max-w-full rounded-2xl border border-border bg-white p-5 sm:p-6", className)}>
      <p className="text-base font-semibold text-ink">{title}</p>
      <div className="mt-4">{children}</div>
      {caption || sourceUrl ? (
        <figcaption className="mt-4 flex flex-col gap-1.5 text-xs leading-relaxed text-muted sm:text-sm">
          {caption ? <span>{caption}</span> : null}
          {sourceUrl ? (
            <span>
              Source:{" "}
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-2">
                {sourceLabel ?? sourceUrl}
              </a>
            </span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Horizontal bar chart of a CBSE paper's unit-wise marks, as an accessible table. */
export function WeightageChart({ entry, className }: { entry: CurriculumEntry; className?: string }) {
  const max = Math.max(...entry.weightage.map((w) => w.marks));
  const title = `CBSE Class ${entry.classN} ${entry.subjectName}: marks by unit (${entry.session})`;
  return (
    <Figure
      title={title}
      caption={entry.note}
      sourceUrl={entry.sourceUrl}
      sourceLabel={`CBSE Curriculum ${entry.session}, Class ${entry.classN} ${entry.subjectName}`}
      className={className}
    >
      <table className="w-full border-separate border-spacing-y-2 text-sm">
        <caption className="sr-only">{title}. Theory paper of {entry.theory} marks.</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Unit</th>
            <th scope="col">Marks out of {entry.theory}</th>
          </tr>
        </thead>
        <tbody>
          {entry.weightage.map((w) => {
            const pct = Math.round((w.marks / entry.theory) * 100);
            return (
              <tr key={w.label} title={`${w.label}: ${w.marks} of ${entry.theory} marks (${pct}%)`}>
                <th scope="row" className="w-[42%] pr-3 text-left align-middle text-[13px] font-medium leading-snug text-ink sm:w-[38%] sm:text-sm">
                  {w.label}
                </th>
                <td className="align-middle">
                  <div className="flex items-center gap-2.5">
                    <div className="h-3 flex-1 rounded-r-[4px] bg-surface-alt" aria-hidden>
                      <div className="h-3 rounded-r-[4px] bg-lime-deep" style={{ width: `${(w.marks / max) * 100}%` }} />
                    </div>
                    <span className="w-14 shrink-0 text-right text-[13px] font-semibold tabular-nums text-ink sm:text-sm">
                      {w.marks}
                      <span className="font-normal text-muted"> · {pct}%</span>
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <SplitBar
        className="mt-5"
        parts={[
          { label: "Theory paper", value: entry.theory, tone: "ink" },
          { label: entry.internalLabel, value: entry.internal, tone: "lime" },
        ]}
      />
    </Figure>
  );
}

/** A single 100% bar splitting a total into two or three labelled parts. */
export function SplitBar({
  parts,
  className,
}: {
  parts: { label: string; value: number; tone: "ink" | "lime" | "muted" }[];
  className?: string;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const toneClass = { ink: "bg-ink", lime: "bg-lime-deep", muted: "bg-border-strong" };
  return (
    <div className={className}>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-[4px]" aria-hidden>
        {parts.map((p) => (
          <div key={p.label} className={toneClass[p.tone]} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted sm:text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 rounded-sm", toneClass[p.tone])} aria-hidden />
            <span>
              {p.label}: <span className="font-semibold text-ink">{p.value}</span> of {total}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Left-to-right process diagram (stacks vertically on phones). */
export function FlowDiagram({
  title,
  caption,
  steps,
  vertical = false,
  className,
}: {
  title: string;
  caption?: string;
  steps: { title: string; description: string }[];
  /** Always stack top-to-bottom (for narrow columns). */
  vertical?: boolean;
  className?: string;
}) {
  const row = !vertical;
  return (
    <Figure title={title} caption={caption} className={className}>
      <ol className={cn("flex flex-col gap-2", row && "lg:flex-row lg:items-stretch lg:gap-0")}>
        {steps.map((s, i) => (
          <li key={s.title} className={cn("flex flex-col items-stretch", row && "lg:flex-1 lg:flex-row lg:items-stretch")}>
            <div className="flex-1 rounded-xl border border-border bg-surface p-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-semibold text-lime-ink">{i + 1}</span>
              <p className="mt-3 text-sm font-semibold text-ink">{s.title}</p>
              {s.description ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.description}</p> : null}
            </div>
            {i < steps.length - 1 ? (
              <span className={cn("flex justify-center py-1 text-muted-2", row && "lg:self-center lg:px-1.5 lg:py-0")} aria-hidden>
                <ArrowDown className={cn("h-4 w-4", row && "lg:hidden")} />
                {row ? <ArrowRight className="hidden h-4 w-4 lg:block" /> : null}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </Figure>
  );
}

/** Prerequisite ladder: each rung depends on the one below it. Rendered bottom-up. */
export function LadderDiagram({
  title,
  caption,
  rungs,
  className,
}: {
  title: string;
  caption?: string;
  /** Ordered foundation-first. */
  rungs: string[];
  className?: string;
}) {
  const top = [...rungs].reverse();
  return (
    <Figure title={title} caption={caption} className={className}>
      <ol className="flex flex-col items-center gap-1.5" aria-label={`${title}, from the most advanced topic down to the foundation`}>
        {top.map((r, i) => {
          const depth = top.length - 1 - i; // 0 = foundation
          return (
            <li key={r} className="flex w-full flex-col items-center gap-1.5">
              <div
                className={cn(
                  "w-full rounded-xl px-4 py-2.5 text-center text-sm font-medium",
                  depth === 0 ? "bg-ink text-white" : "border border-border bg-surface text-ink",
                )}
                style={{ maxWidth: `${62 + depth * (38 / Math.max(top.length - 1, 1))}%` }}
              >
                {r}
                {depth === 0 ? <span className="ml-2 text-xs font-normal text-lime-ink">foundation</span> : null}
              </div>
              {i < top.length - 1 ? <ArrowDown className="h-3.5 w-3.5 rotate-180 text-muted-2" aria-hidden /> : null}
            </li>
          );
        })}
      </ol>
    </Figure>
  );
}

/** Key–value fact sheet, e.g. "Board exam: SSLC (Class 10)". */
export function FactSheet({
  title,
  facts,
  sourceUrl,
  sourceLabel,
  caption,
  className,
}: {
  title: string;
  facts: { label: string; value: string }[];
  sourceUrl?: string;
  sourceLabel?: string;
  caption?: string;
  className?: string;
}) {
  return (
    <Figure title={title} caption={caption} sourceUrl={sourceUrl} sourceLabel={sourceLabel} className={className}>
      <dl className="divide-y divide-border">
        {facts.map((f) => (
          <div key={f.label} className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
            <dt className="text-sm font-semibold text-ink">{f.label}</dt>
            <dd className="text-sm leading-relaxed text-muted">{f.value}</dd>
          </div>
        ))}
      </dl>
    </Figure>
  );
}

/** Generic comparison table (rows × columns), horizontally scrollable on phones. */
export function ComparisonTable({
  title,
  columns,
  rows,
  caption,
  sourceUrl,
  sourceLabel,
  className,
}: {
  title: string;
  columns: string[];
  rows: { label: string; cells: string[] }[];
  caption?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  className?: string;
}) {
  return (
    <Figure title={title} caption={caption} sourceUrl={sourceUrl} sourceLabel={sourceLabel} className={className}>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-border-strong">
              <th scope="col" className="py-2.5 pr-4 font-semibold text-ink" />
              {columns.map((c) => (
                <th key={c} scope="col" className="py-2.5 pr-4 font-semibold text-ink">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-border last:border-0">
                <th scope="row" className="py-3 pr-4 align-top font-medium text-ink">
                  {r.label}
                </th>
                {r.cells.map((cell, i) => (
                  <td key={`${r.label}-${i}`} className="py-3 pr-4 align-top leading-relaxed text-muted">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Figure>
  );
}
