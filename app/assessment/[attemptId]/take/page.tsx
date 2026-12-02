"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Clock, Flag, ChevronLeft, ChevronRight, Menu, X, CheckCircle2, CloudOff, Loader2, Check, XCircle, Volume2 } from "lucide-react";
import { useSession } from "@/lib/auth/SessionProvider";
import { Button } from "@/components/ui/Button";
import { AnswerInput } from "@/components/assessment/AnswerInput";
import { MathText } from "@/components/assessment/MathText";
import { QuestionKeyView } from "@/components/questionbank/QuestionKeyView";
import { fetchWithToast, toast, toastResponseError } from "@/lib/toast";
import { acknowledge, discard, enqueue, readOutbox, reconcile } from "@/lib/client/answerOutbox";

type Reveal = {
  isCorrect: boolean | null;
  marksObtained: number | null;
  correctContent: unknown;
  explanation: string | null;
  workedSolution: string | null;
};

type QuestionItem = {
  moduleQuestionId: string;
  marks: number;
  negativeMarks: number;
  question: { id: string; type: string; text: string; content: Record<string, unknown>; media: unknown; passageTitle?: string | null; passage?: string | null };
  state: string;
  response: Record<string, unknown> | null;
  attachments: { id: string; fileUrl: string; fileName: string }[];
  committed?: boolean;
  reveal?: Reveal | null;
  saveSeq?: number;
};

type ModuleData = { id: string; name: string; questions: QuestionItem[] };

type TakePayload = {
  attempt: { id: string; status: string; serverExpiresAt: string | null };
  assessment: {
    id: string;
    title: string;
    freeNavigation: boolean;
    negativeMarkingEnabled: boolean;
    mode?: "FORMAL" | "PRACTICE";
    stage?: "FOUNDATION" | "CONCEPTUAL" | "EXCELLENCE" | null;
    selfGenerated?: boolean;
  };
  modules: ModuleData[];
};

type SaveStatus = "idle" | "saving" | "offline";

const STATE_COLOR: Record<string, string> = {
  NOT_VISITED: "bg-white border-border text-muted",
  VISITED: "bg-white border-border-strong text-ink",
  ANSWERED: "bg-lime text-white border-lime",
  MARKED_FOR_REVIEW: "bg-ink text-white border-ink",
  ANSWERED_MARKED: "bg-purple-600 text-white border-purple-600",
};

const RETRY_MS = 10_000;

export default function TakeAssessmentPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { session, ready } = useSession();

  const [data, setData] = useState<TakePayload | null>(null);
  const [moduleIndex, setModuleIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [pendingCount, setPendingCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const serverSeqs = useRef<Record<string, number>>({});
  const inFlight = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace("/login");
  }, [ready, session, router]);

  const refreshPending = useCallback(() => {
    const n = Object.keys(readOutbox(window.localStorage, attemptId)).length;
    setPendingCount(n);
    return n;
  }, [attemptId]);

  /** Sends one queued answer. Network/5xx ⇒ stays queued; 4xx ⇒ dropped (the server rejected it for good). */
  const sendQueued = useCallback(
    async (moduleQuestionId: string): Promise<boolean> => {
      const entry = readOutbox(window.localStorage, attemptId)[moduleQuestionId];
      if (!entry) return true;
      if (inFlight.current.has(moduleQuestionId)) return false;
      inFlight.current.add(moduleQuestionId);
      setSaveStatus("saving");
      try {
        const res = await fetch(`/api/student/attempts/${attemptId}/answers/${moduleQuestionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ response: entry.response, seq: entry.seq }),
        }).catch(() => null);
        if (res?.ok) {
          serverSeqs.current[moduleQuestionId] = Math.max(serverSeqs.current[moduleQuestionId] ?? 0, entry.seq);
          acknowledge(window.localStorage, attemptId, moduleQuestionId, entry.seq);
          return true;
        }
        if (res && res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
          discard(window.localStorage, attemptId, moduleQuestionId);
          await toastResponseError(res, "That answer couldn't be saved.");
          return true;
        }
        return false;
      } finally {
        inFlight.current.delete(moduleQuestionId);
        const left = refreshPending();
        setSaveStatus(left === 0 ? "idle" : navigator.onLine === false || inFlight.current.size === 0 ? "offline" : "saving");
      }
    },
    [attemptId, refreshPending],
  );

  const flushAll = useCallback(async () => {
    const keys = Object.keys(readOutbox(window.localStorage, attemptId));
    const results = await Promise.all(keys.map((k) => sendQueued(k)));
    return results.every(Boolean) && refreshPending() === 0;
  }, [attemptId, sendQueued, refreshPending]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/student/attempts/${attemptId}`);
    if (!res.ok) {
      if (res.status === 400) setSubmitted(true);
      return;
    }
    const body = (await res.json()) as TakePayload;

    // Server is authoritative; the outbox only re-applies answers newer than
    // what the server holds (saved here, never acknowledged), then resends them.
    const seqs: Record<string, number> = {};
    for (const mod of body.modules) for (const q of mod.questions) seqs[q.moduleQuestionId] = q.saveSeq ?? 0;
    serverSeqs.current = seqs;
    const pending = reconcile(window.localStorage, attemptId, seqs);
    for (const mod of body.modules) {
      for (const q of mod.questions) {
        const local = pending[q.moduleQuestionId];
        if (local && !q.committed) q.response = local.response;
      }
    }
    setData(body);
    refreshPending();
    if (Object.keys(pending).length) void flushAll();
  }, [attemptId, flushAll, refreshPending]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Retry queued answers on reconnect and periodically while any are waiting.
  useEffect(() => {
    const onOnline = () => void flushAll();
    window.addEventListener("online", onOnline);
    const interval = setInterval(() => {
      if (Object.keys(readOutbox(window.localStorage, attemptId)).length) void flushAll();
    }, RETRY_MS);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(interval);
    };
  }, [attemptId, flushAll]);

  useEffect(() => {
    if (!data?.attempt.serverExpiresAt) return;
    const deadline = new Date(data.attempt.serverExpiresAt).getTime();
    const tick = () => setRemainingSeconds(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [data?.attempt.serverExpiresAt]);

  const handleSubmit = useCallback(async () => {
    // Get every queued answer to the server first; the server's grace window
    // covers saves that arrive a few seconds after the deadline.
    const flushed = await flushAll();
    if (!flushed && navigator.onLine === false) {
      toast.error("You're offline — your answers are kept on this device. Submit again when you're back online.");
      return;
    }
    const res = await fetch(`/api/student/attempts/${attemptId}/submit`, { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      if (res) await toastResponseError(res, "Couldn't submit. Please try again.");
      else toast.error("Couldn't submit. Check your connection and try again.");
      return;
    }
    toast.success("Submitted");
    setSubmitted(true);
  }, [attemptId, flushAll]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (remainingSeconds === 0 && !submitted) handleSubmit();
  }, [remainingSeconds, submitted, handleSubmit]);

  const flatQuestions = useMemo(() => data?.modules.flatMap((m) => m.questions) ?? [], [data]);
  const currentModule = data?.modules[moduleIndex];
  const currentQuestion = currentModule?.questions[questionIndex];
  const isPractice = data?.assessment.mode === "PRACTICE";

  useEffect(() => {
    if (!currentQuestion) return;
    fetch(`/api/student/attempts/${attemptId}/visit/${currentQuestion.moduleQuestionId}`, { method: "POST" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.moduleQuestionId]);

  function patchQuestion(moduleQuestionId: string, patch: Partial<QuestionItem>) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            modules: prev.modules.map((m) => ({
              ...m,
              questions: m.questions.map((q) => (q.moduleQuestionId === moduleQuestionId ? { ...q, ...patch } : q)),
            })),
          }
        : prev,
    );
  }

  function updateResponse(moduleQuestionId: string, response: Record<string, unknown>) {
    const cleared = Object.keys(response).length === 0;
    patchQuestion(moduleQuestionId, { response: cleared ? null : response, state: cleared ? "VISITED" : "ANSWERED" });
    // Persist locally first, then send (debounced) — the outbox is the source of truth until acknowledged.
    enqueue(window.localStorage, attemptId, moduleQuestionId, response, serverSeqs.current[moduleQuestionId] ?? 0);
    refreshPending();
    setSaveStatus("saving");
    clearTimeout(saveTimers.current[moduleQuestionId]);
    saveTimers.current[moduleQuestionId] = setTimeout(() => void sendQueued(moduleQuestionId), 600);
  }

  async function checkAnswer() {
    if (!currentQuestion) return;
    setChecking(true);
    clearTimeout(saveTimers.current[currentQuestion.moduleQuestionId]);
    const saved = await sendQueued(currentQuestion.moduleQuestionId);
    if (!saved) {
      setChecking(false);
      toast.error("Your answer hasn't reached the server yet — check your connection and try again.");
      return;
    }
    const res = await fetch(`/api/student/attempts/${attemptId}/commit/${currentQuestion.moduleQuestionId}`, { method: "POST" }).catch(() => null);
    setChecking(false);
    if (!res?.ok) {
      if (res) await toastResponseError(res, "Couldn't check that answer.");
      else toast.error("Couldn't check that answer. Check your connection.");
      return;
    }
    const { reveal } = (await res.json()) as { reveal: Reveal };
    patchQuestion(currentQuestion.moduleQuestionId, { committed: true, reveal });
  }

  async function uploadAttachment(moduleQuestionId: string, file: File) {
    const formData = new FormData();
    formData.set("file", file);
    const res = await fetchWithToast(
      `/api/student/attempts/${attemptId}/answers/${moduleQuestionId}/attachment`,
      { method: "POST", body: formData },
      { error: "Could not upload the file.", success: "File attached" },
    );
    if (res) await load();
  }

  async function toggleMarkForReview() {
    if (!currentQuestion) return;
    const marked = currentQuestion.state !== "MARKED_FOR_REVIEW" && currentQuestion.state !== "ANSWERED_MARKED";
    await fetchWithToast(
      `/api/student/attempts/${attemptId}/mark-review/${currentQuestion.moduleQuestionId}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marked }),
      },
      { error: "Could not update the review mark." },
    );
    await load();
  }

  function jumpTo(mIndex: number, qIndex: number) {
    setModuleIndex(mIndex);
    setQuestionIndex(qIndex);
    setPaletteOpen(false);
  }

  if (submitted) {
    const selfGenerated = Boolean(data?.assessment.selfGenerated);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-6 text-center">
        <CheckCircle2 className="h-12 w-12 text-lime" />
        <h1 className="text-2xl font-semibold text-ink">{selfGenerated ? "Nice work — all done!" : "Assessment submitted successfully."}</h1>
        <p className="max-w-md text-sm text-muted">
          {selfGenerated
            ? "Your report is ready, with explanations for every question."
            : "Your answers have been recorded. Your mentor will publish your result once evaluation is complete."}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {selfGenerated && data ? (
            <Button href={`/student/assessments/${data.assessment.id}/result`} variant="primary-black">
              See my report
            </Button>
          ) : null}
          <Button href={selfGenerated ? "/student/practice" : "/student/assessments"} variant={selfGenerated ? "secondary-outline" : "primary-black"}>
            {selfGenerated ? "Practise more" : "Back to Assessments"}
          </Button>
        </div>
      </div>
    );
  }

  if (!data || !currentModule || !currentQuestion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" aria-hidden />
      </div>
    );
  }

  const answeredCount = flatQuestions.filter((q) => q.state === "ANSWERED" || q.state === "ANSWERED_MARKED").length;
  const minutes = remainingSeconds !== null ? Math.floor(remainingSeconds / 60) : null;
  const seconds = remainingSeconds !== null ? remainingSeconds % 60 : null;
  const locked = Boolean(currentQuestion.committed);
  const reveal = currentQuestion.reveal;
  // Practice sets are untimed for the student (the server still keeps a generous deadline).
  // Phase 6 layouts (lib/curriculum/stage.ts): Classes 3–5 get one big card
  // at a time with a progress bar and read-aloud; 6–8 a collapsible palette;
  // 9–12 the exam palette. No stage (no profile yet) ⇒ exam layout.
  const stage = data.assessment.stage ?? "EXCELLENCE";
  const foundation = stage === "FOUNDATION";
  const showTimer = remainingSeconds !== null && !isPractice && !foundation;
  const position = flatQuestions.indexOf(currentQuestion) + 1;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="flex items-center justify-between border-b border-border bg-white px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{data.assessment.title}</p>
          <p className="text-xs text-muted">{currentModule.name}</p>
        </div>
        <div className="flex items-center gap-4">
          <SaveIndicator status={saveStatus} pending={pendingCount} />
          {showTimer ? (
            <div className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${remainingSeconds! < 60 ? "bg-error-soft text-error" : "bg-ink text-white"}`}>
              <Clock className="h-4 w-4" />
              {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
            </div>
          ) : null}
          {foundation ? null : (
            <button
              onClick={() => setPaletteOpen((v) => !v)}
              className={stage === "EXCELLENCE" ? "lg:hidden" : "flex items-center gap-1.5 text-sm text-muted hover:text-ink"}
              aria-label="Question palette"
              aria-expanded={paletteOpen}
            >
              {paletteOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              {stage === "CONCEPTUAL" ? <span className="hidden sm:inline">Questions</span> : null}
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        <main className="flex flex-1 flex-col gap-6 p-4 sm:p-8">
          <div className="mx-auto w-full max-w-2xl flex-1">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
              Question {flatQuestions.indexOf(currentQuestion) + 1} of {flatQuestions.length} · {currentQuestion.marks} marks
              {data.assessment.negativeMarkingEnabled && currentQuestion.negativeMarks > 0 ? ` (-${currentQuestion.negativeMarks} if wrong)` : ""}
            </p>
            {currentQuestion.question.passage ? (
              <section className="mb-5 rounded-2xl border border-border bg-white p-4" aria-label="Passage">
                {currentQuestion.question.passageTitle ? <p className="mb-2 text-sm font-semibold text-ink">{currentQuestion.question.passageTitle}</p> : null}
                <MathText text={currentQuestion.question.passage} className="block max-h-72 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-ink" />
              </section>
            ) : null}
            {foundation ? (
              <div className="mb-4 flex items-center gap-3" aria-label={`Question ${position} of ${flatQuestions.length}`}>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-lime transition-all" style={{ width: `${(position / flatQuestions.length) * 100}%` }} />
                </div>
                <ReadAloudButton text={[currentQuestion.question.passage, currentQuestion.question.text].filter(Boolean).join(". ")} />
              </div>
            ) : null}
            <MathText
              text={currentQuestion.question.text}
              className={`mb-6 block font-medium leading-relaxed text-ink ${foundation ? "text-2xl" : "text-lg"}`}
            />

            <fieldset disabled={locked} className={locked ? "opacity-80" : undefined}>
              <AnswerInput
                type={currentQuestion.question.type}
                content={currentQuestion.question.content}
                response={currentQuestion.response}
                onChange={(response) => updateResponse(currentQuestion.moduleQuestionId, response)}
                onUploadAttachment={(file) => uploadAttachment(currentQuestion.moduleQuestionId, file)}
                attachments={currentQuestion.attachments}
              />
            </fieldset>

            {isPractice && !locked ? (
              <Button className="mt-5" size="sm" onClick={checkAnswer} disabled={checking || !currentQuestion.response || Object.keys(currentQuestion.response).length === 0}>
                {checking ? "Checking…" : "Check answer"}
              </Button>
            ) : null}

            {isPractice && reveal ? <RevealPanel reveal={reveal} type={currentQuestion.question.type} maxMarks={currentQuestion.marks} young={foundation} /> : null}
          </div>

          <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button
              variant="secondary-outline"
              size="sm"
              onClick={() => (questionIndex > 0 ? setQuestionIndex(questionIndex - 1) : moduleIndex > 0 && jumpTo(moduleIndex - 1, data.modules[moduleIndex - 1].questions.length - 1))}
              disabled={moduleIndex === 0 && questionIndex === 0}
              className="gap-1.5"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            {!locked ? (
              <Button variant="secondary-outline" size="sm" onClick={() => updateResponse(currentQuestion.moduleQuestionId, {})}>
                Clear Response
              </Button>
            ) : null}
            {!isPractice ? (
              <Button variant="secondary-outline" size="sm" onClick={toggleMarkForReview} className="gap-1.5">
                <Flag className="h-4 w-4" />
                {currentQuestion.state === "MARKED_FOR_REVIEW" || currentQuestion.state === "ANSWERED_MARKED" ? "Unmark" : "Mark for Review"}
              </Button>
            ) : null}
            <Button
              variant="primary-black"
              size="sm"
              className="ml-auto gap-1.5"
              onClick={() =>
                questionIndex < currentModule.questions.length - 1
                  ? setQuestionIndex(questionIndex + 1)
                  : moduleIndex < data.modules.length - 1 && jumpTo(moduleIndex + 1, 0)
              }
              disabled={moduleIndex === data.modules.length - 1 && questionIndex === currentModule.questions.length - 1}
            >
              {isPractice ? "Next" : "Save & Next"} <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="primary-lime" size="sm" onClick={() => setConfirmSubmit(true)}>
              {isPractice ? "Finish" : "Submit Test"}
            </Button>
          </div>
        </main>

        <aside
          className={`w-72 shrink-0 border-l border-border bg-white p-4 ${
            foundation ? "hidden" : stage === "CONCEPTUAL" ? (paletteOpen ? "block" : "hidden") : `${paletteOpen ? "block" : "hidden"} lg:block`
          }`}
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
            {answeredCount} of {flatQuestions.length} answered
          </p>
          {data.modules.map((m, mi) => (
            <div key={m.id} className="mb-4">
              <p className="mb-2 text-xs font-medium text-muted">{m.name}</p>
              <div className="grid grid-cols-6 gap-2">
                {m.questions.map((q, qi) => (
                  <button
                    key={q.moduleQuestionId}
                    onClick={() => jumpTo(mi, qi)}
                    aria-label={`Question ${qi + 1}${q.committed ? (q.reveal?.isCorrect ? ", correct" : ", checked") : ""}`}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-semibold ${STATE_COLOR[q.state]} ${
                      mi === moduleIndex && qi === questionIndex ? "ring-2 ring-ink ring-offset-1" : ""
                    }`}
                  >
                    {q.committed ? (q.reveal?.isCorrect ? <Check className="h-4 w-4" /> : <XCircle className="h-4 w-4" />) : qi + 1}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>
      </div>

      {confirmSubmit ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6">
            <h2 className="text-lg font-semibold text-ink">{isPractice ? "Finish this practice?" : "Submit Test?"}</h2>
            <p className="mt-2 text-sm text-muted">
              You have {flatQuestions.length - answeredCount} unanswered question(s). Once submitted, you cannot change your answers.
              {pendingCount ? ` ${pendingCount} answer(s) are still being saved — we'll send them first.` : ""}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" size="sm" onClick={() => setConfirmSubmit(false)}>
                Cancel
              </Button>
              <Button variant="primary-lime" size="sm" onClick={handleSubmit}>
                {isPractice ? "Finish" : "Submit Test"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SaveIndicator({ status, pending }: { status: SaveStatus; pending: number }) {
  if (status === "saving") {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted" role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving…
      </span>
    );
  }
  if (status === "offline" || pending > 0) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-error" role="status">
        <CloudOff className="h-3.5 w-3.5" aria-hidden /> {pending} not saved yet — will retry
      </span>
    );
  }
  return (
    <span className="hidden items-center gap-1.5 text-xs text-muted sm:flex" role="status">
      <Check className="h-3.5 w-3.5" aria-hidden /> All answers saved
    </span>
  );
}

function RevealPanel({ reveal, type, maxMarks, young = false }: { reveal: Reveal; type: string; maxMarks: number; young?: boolean }) {
  const partial = !reveal.isCorrect && (reveal.marksObtained ?? 0) > 0;
  return (
    <div
      className={`mt-5 flex flex-col gap-3 rounded-2xl border p-4 ${reveal.isCorrect ? "border-lime bg-lime-soft/40" : "border-border bg-white"}`}
      role="status"
      aria-live="polite"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        {reveal.isCorrect ? <CheckCircle2 className="h-5 w-5 text-lime" aria-hidden /> : <XCircle className="h-5 w-5 text-muted" aria-hidden />}
        {reveal.isCorrect
          ? young ? "Yes! You got it! 🌟" : "Correct — well done!"
          : partial
            ? young ? "Almost there! Some of it is right." : `Partly right (${reveal.marksObtained}/${maxMarks})`
            : young ? "Good try! Let's see how it works." : "Not quite — here's how it works"}
      </p>
      {!reveal.isCorrect ? (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Correct answer</p>
          <QuestionKeyView type={type} text="" content={reveal.correctContent} />
        </div>
      ) : null}
      {reveal.explanation ? <MathText text={reveal.explanation} className="block text-sm text-ink" /> : null}
      {reveal.workedSolution ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-medium text-ink">Show the full solution</summary>
          <MathText text={reveal.workedSolution} className="mt-2 block whitespace-pre-line text-ink" />
        </details>
      ) : null}
    </div>
  );
}

/** Classes 3–5: reads the question aloud with the browser's built-in speech (no data leaves the device). */
function ReadAloudButton({ text }: { text: string }) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text.replace(/\$+/g, " "));
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
      }}
      className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-medium text-ink hover:border-ink/40"
      aria-label="Read the question aloud"
    >
      <Volume2 className="h-4 w-4" aria-hidden /> Read aloud
    </button>
  );
}
