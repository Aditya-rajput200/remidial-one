// SEO quality-gate audit: `npm run seo:audit` (add `-- --all` to include
// passing pages, `-- --json` for machine-readable output).
//
// Prints every inventory page's family, indexability and gate failures, plus a
// per-family summary and the business data live pages are still waiting on
// (fees, verified mentors), which is listed separately from page issues. Use it before each programmatic batch (plan §9): a new
// family only launches when its strict pages pass.
import { gatedInventory } from "@/lib/seo/inventory";

const args = new Set(process.argv.slice(2));
const pages = gatedInventory();

if (args.has("--json")) {
  console.log(JSON.stringify(pages, null, 2));
  process.exit(0);
}

const byFamily = new Map<string, { total: number; indexable: number; withIssues: number }>();
for (const p of pages) {
  const s = byFamily.get(p.family) ?? { total: 0, indexable: 0, withIssues: 0 };
  s.total += 1;
  if (p.verdict.indexable) s.indexable += 1;
  if (p.verdict.failures.length) s.withIssues += 1;
  byFamily.set(p.family, s);
}

console.log("\nSEO inventory — per family\n");
console.table(
  [...byFamily.entries()].map(([family, s]) => ({ family, pages: s.total, indexable: s.indexable, "with issues": s.withIssues })),
);

const rows = pages.filter((p) => args.has("--all") || p.verdict.failures.length > 0);
console.log(`\nPages ${args.has("--all") ? "" : "with gate findings "}(${rows.length}/${pages.length})\n`);
for (const p of rows) {
  const state = p.verdict.indexable ? (p.verdict.failures.length ? "INDEX (legacy, issues)" : "INDEX") : "NOINDEX";
  console.log(`${state.padEnd(22)} ${p.family.padEnd(18)} ${p.path}`);
  for (const f of p.verdict.failures) console.log(`${"".padEnd(24)}${f.blocking ? "✖" : "•"} ${f.rule}: ${f.message}`);
}

// Rule frequency — what to fix first across the site.
const ruleCounts = new Map<string, number>();
for (const p of pages) for (const f of p.verdict.failures) ruleCounts.set(f.rule, (ruleCounts.get(f.rule) ?? 0) + 1);
console.log("\nMost common findings\n");
console.table([...ruleCounts.entries()].sort((a, b) => b[1] - a[1]).map(([rule, count]) => ({ rule, pages: count })));

// Business data still to supply (not page issues): fees, verified mentors.
const pendingCounts = new Map<string, string[]>();
for (const p of pages) for (const f of p.verdict.pending) pendingCounts.set(f.rule, [...(pendingCounts.get(f.rule) ?? []), p.path]);
if (pendingCounts.size) {
  console.log("\nData pending (supply this data to strengthen these pages; not a page issue)\n");
  console.table([...pendingCounts.entries()].map(([rule, paths]) => ({ data: rule, pages: paths.length })));
}
