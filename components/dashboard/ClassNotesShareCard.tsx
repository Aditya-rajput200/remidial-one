"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Send, Sparkles } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { Button } from "@/components/ui/Button";

type SharedPdf = { id: string; title: string; fileUrl: string; fileName: string; createdAt: string };
type ClassNotesResponse = {
  classNote: { id: string; content: string; updatedAt: string } | null;
  sharedPdf: SharedPdf | null;
};

type Step = "idle" | "loading-board" | "drawing" | "writing";

const STEP_LABEL: Record<Step, string> = {
  idle: "",
  "loading-board": "Loading today's whiteboard…",
  drawing: "Drawing the board pages…",
  writing: "Writing notes & building the PDF…",
};

/**
 * After-class: one click turns the class's whiteboard into AI notes, typesets
 * them (plus every board page) into a PDF and shares it with the student —
 * who gets a notification + email and finds it under Resources.
 */
export function ClassNotesShareCard({ bookingId, studentName }: { bookingId: string; studentName: string }) {
  const key = `/api/bookings/${bookingId}/class-notes`;
  const { data } = useApi<ClassNotesResponse>(key);
  const [step, setStep] = useState<Step>("idle");
  const [showNotes, setShowNotes] = useState(false);
  const busy = step !== "idle";
  const sectionRef = useRef<HTMLElement | null>(null);

  // Arriving via "Share notes PDF" on a class card (…/report#class-notes).
  useEffect(() => {
    if (window.location.hash === "#class-notes") sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  async function generateAndShare() {
    try {
      setStep("loading-board");
      const boardRes = await fetch(`/api/bookings/${bookingId}/whiteboard-export`);
      if (!boardRes.ok) throw new Error("Could not load this class's whiteboard.");
      const { pages } = await boardRes.json();

      setStep("drawing");
      const { renderBoardPages } = await import("@/components/whiteboard/export/renderBoardPages");
      const pageImages = await renderBoardPages(pages ?? []);
      if (pageImages.length === 0) {
        toast.error("The whiteboard for this class is empty", {
          description: "Notes are written from what was on the board — nothing was drawn in this class.",
        });
        return;
      }

      setStep("writing");
      const res = await fetch(key, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageImages: pageImages.slice(0, 8), share: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not create the class notes.");

      invalidateApi(key);
      invalidateApi(`/api/classes/${bookingId}`); // the report's "notes" list now includes the PDF
      toast.success(`Notes PDF shared with ${studentName}`, {
        description: "They've been notified and can download it from Resources.",
      });
    } catch (error) {
      toastError(error, "Could not create the class notes. Please try again.");
    } finally {
      setStep("idle");
    }
  }

  const shared = data?.sharedPdf ?? null;
  const note = data?.classNote ?? null;

  return (
    <section ref={sectionRef} id="class-notes" className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-ink">
          <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-ink">Class notes PDF</h2>
          <p className="mt-0.5 text-sm text-muted">
            {shared
              ? `Shared with ${studentName} on ${new Date(shared.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.`
              : `Turn today's whiteboard into written notes and share them with ${studentName} as a PDF.`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={generateAndShare} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
          {busy ? STEP_LABEL[step] : shared ? "Regenerate & re-share" : "Generate & share notes PDF"}
        </Button>
        {shared ? (
          <Button href={shared.fileUrl} target="_blank" rel="noreferrer" variant="secondary-outline" size="sm">
            <Download className="h-4 w-4" aria-hidden />
            Download PDF
          </Button>
        ) : null}
        {note ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowNotes((v) => !v)}>
            <FileText className="h-4 w-4" aria-hidden />
            {showNotes ? "Hide notes" : "Preview notes"}
          </Button>
        ) : null}
      </div>

      {showNotes && note ? (
        <div className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed text-ink">
          {note.content}
        </div>
      ) : null}
    </section>
  );
}
