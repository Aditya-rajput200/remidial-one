"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, Download, FileUp } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SyllabusTopicPicker, type SyllabusClassification } from "@/components/curriculum/SyllabusTopicPicker";
import { CSV_COLUMNS, MAX_IMPORT_ROWS, csvRowsToQuestions, parseCsv, toCsv } from "@/lib/questionbank/csv";
import { toast } from "@/lib/toast";

type ServerRow = { row: number; ok: boolean; errors?: string[]; duplicateOf?: string; question?: { type: string; text: string } };
type ServerResult = { headerErrors: string[]; rows: ServerRow[]; created: number };

const TEMPLATE_ROWS = [
  [...CSV_COLUMNS],
  ["MCQ", "What is 3 + 4?", "5|6|7|8", "3", "3 + 4 = 7", "Count on from 3", "1", "Recall", "1", "0", "30", "addition", "", "", "", "", "", "", ""],
  ["MULTIPLE_CORRECT", "Which are prime numbers?", "2|4|5|9", "1|3", "2 and 5 have exactly two factors", "", "3", "Understanding", "2", "0", "45", "", "", "", "", "yes", "", "", ""],
  ["TRUE_FALSE", "The Sun is a star.", "", "true", "The Sun is a star at the centre of our solar system", "", "1", "Recall", "1", "0", "20", "", "", "", "", "", "", "", ""],
  ["FILL_BLANK", "The capital of India is ____.", "", "New Delhi|Delhi", "New Delhi is the capital", "", "2", "Recall", "1", "0", "30", "", "", "", "", "", "", "", ""],
  ["NUMERICAL", "A car travels 120 km in 2 hours. Its speed in km/h?", "", "60", "Speed = distance ÷ time = 60 km/h", "", "3", "Application", "2", "0", "60", "", "0", "km/h", "", "", "", "", ""],
  ["MATCH_FOLLOWING", "Match the animal to its sound.", "Dog=Bark|Cat=Meow|Cow=Moo", "", "", "", "1", "Recall", "3", "0", "45", "", "", "", "", "yes", "", "", ""],
  ["SEQUENCE", "Put the life cycle of a butterfly in order.", "Egg|Caterpillar|Pupa|Butterfly", "", "Egg → caterpillar → pupa → adult", "", "2", "Understanding", "2", "0", "45", "", "", "", "", "", "", "", ""],
  ["SHORT_ANSWER", "Why do we see lightning before thunder?", "", "Light travels faster than sound", "", "", "3", "Understanding", "2", "0", "90", "", "", "", "Says light is faster than sound:1|Links it to seeing before hearing:1", "", "yes", "CBSE", "2024"],
];

export default function ImportQuestionsPage() {
  const base = usePathname()?.startsWith("/admin") ? "/admin/question-bank" : "/mentor/assessments/question-bank";
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [placement, setPlacement] = useState<SyllabusClassification>({ objectiveIds: [] });
  const [server, setServer] = useState<ServerResult | null>(null);
  const [busy, setBusy] = useState(false);

  // Instant client-side preview; the server re-validates and adds duplicate checks.
  const local = useMemo(() => (csv ? csvRowsToQuestions(parseCsv(csv)) : null), [csv]);
  const okCount = local?.results.filter((r) => r.ok).length ?? 0;

  async function send(commit: boolean) {
    setBusy(true);
    const res = await fetch("/api/questions/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv, commit, subjectId: placement.subjectId, chapterId: placement.chapterId, topicId: placement.topicId }),
    }).catch(() => null);
    setBusy(false);
    const body = (await res?.json().catch(() => null)) as (ServerResult & { error?: string }) | null;
    if (!res?.ok || !body) return toast.error(body?.error ?? "The import failed. Please try again.");
    setServer(body);
    if (commit) toast.success(`Imported ${body.created} question${body.created === 1 ? "" : "s"} as drafts`);
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([toCsv(TEMPLATE_ROWS)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "question-import-template.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const rows: ServerRow[] = server?.rows ?? (local?.results.map((r) => (r.ok ? { row: r.row, ok: true, question: r.question } : { row: r.row, ok: false, errors: r.errors })) ?? []);
  const importable = server ? server.rows.filter((r) => r.ok && !r.duplicateOf).length : okCount;

  return (
    <div className="flex flex-col gap-5">
      <Link href={base} className="flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Question bank
      </Link>
      <PageHeader
        title="Import questions"
        description={`Upload a CSV (up to ${MAX_IMPORT_ROWS} questions). Rows are checked first; nothing is saved until you confirm. Imported questions arrive as drafts and still go through review.`}
        action={
          <Button variant="secondary-outline" className="gap-1.5" onClick={downloadTemplate}>
            <Download className="h-4 w-4" aria-hidden /> Template with examples
          </Button>
        }
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border-strong px-4 py-8 text-center hover:bg-surface">
          <FileUp className="h-6 w-6 text-muted" aria-hidden />
          <span className="text-sm font-medium text-ink">{fileName || "Choose a .csv file"}</span>
          <span className="text-xs text-muted">Save as “CSV UTF-8” from Excel or Google Sheets</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 2_000_000) return toast.error("That file is over 2 MB.");
              setFileName(file.name);
              setServer(null);
              setCsv(await file.text());
            }}
          />
        </label>

        <div>
          <p className="mb-2 text-sm font-medium text-ink">Put every question under (optional, recommended)</p>
          <SyllabusTopicPicker value={placement} onChange={(next) => { setPlacement(next); setServer(null); }} />
          <p className="mt-1 text-xs text-muted">Questions need a syllabus topic before they can be sent for review. You can also set it later per question.</p>
        </div>
      </div>

      {local?.headerErrors.length ? (
        <p className="rounded-2xl border border-border bg-white p-4 text-sm text-error">{local.headerErrors.join(" ")}</p>
      ) : rows.length ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink">
              {importable} of {rows.length} row{rows.length === 1 ? "" : "s"} ready
              {server ? " (checked against the bank)" : ""}
            </p>
            {!server ? (
              <Button size="sm" variant="secondary-outline" onClick={() => send(false)} disabled={busy}>
                {busy ? "Checking…" : "Check for duplicates"}
              </Button>
            ) : null}
            <Button size="sm" onClick={() => send(true)} disabled={busy || !server || importable === 0 || server.created > 0}>
              {server?.created ? `Imported ${server.created}` : `Import ${importable} question${importable === 1 ? "" : "s"}`}
            </Button>
          </div>
          <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white">
            {rows.map((r) => (
              <div key={r.row} className="flex items-start gap-3 p-3 text-sm">
                <span className="w-12 shrink-0 text-xs text-muted">Row {r.row}</span>
                <div className="min-w-0 flex-1">
                  {r.ok ? (
                    <>
                      <p className="truncate text-ink">{r.question?.text}</p>
                      {r.duplicateOf ? <p className="text-xs text-error">Skipped — duplicate. {r.duplicateOf}</p> : null}
                    </>
                  ) : (
                    <p className="text-xs text-error">{r.errors?.join(" · ")}</p>
                  )}
                </div>
                {r.ok ? <Badge tone={r.duplicateOf ? "ink" : "lime"}>{r.duplicateOf ? "Duplicate" : (r.question?.type ?? "OK")}</Badge> : <Badge tone="ink">Error</Badge>}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
