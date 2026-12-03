"use client";

import { Download } from "lucide-react";

/** "Download PDF" via the browser's print dialog (Save as PDF) — no PDF library needed. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-soft print:hidden"
    >
      <Download className="h-4 w-4" /> Download PDF
    </button>
  );
}
