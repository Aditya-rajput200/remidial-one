"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Copy, Info, Mail } from "lucide-react";
import { useSession } from "@/lib/auth/SessionProvider";
import { Logo } from "@/components/layout/Logo";
import { DemoClassroom, type RoomAuth } from "@/components/session/DemoClassroom";
import type { WhiteboardSource } from "@/components/whiteboard/source";
import { DEMO_RATING_CATEGORIES } from "@/lib/teacher/constants";
import { toast, toastError } from "@/lib/toast";

type HostDemo = {
  id: string;
  mentorProfileId: string;
  teacherName: string;
  teacherEmail: string;
  scheduledAt: string;
  durationMinutes: number | null;
  subject: string | null;
  gradeLabel: string | null;
  topic: string | null;
  notes: string | null;
  result: "PASS" | "FAIL" | "REDEMO_REQUIRED" | null;
  ratings: Record<string, number> | null;
  evaluatorComments: string | null;
  evaluatorName: string | null;
  opensAt: string;
  closesAt: string;
  teacherJoinUrl: string | null;
};

function fmt(d: string) {
  return new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/** Staff side of a teacher demo: join the applicant's classroom and score them live. */
export default function DemoHostRoomPage(props: PageProps<"/demo-room/host/[id]/[demoId]">) {
  const { id, demoId } = use(props.params);
  const router = useRouter();
  const { session, ready } = useSession();
  const [demo, setDemo] = useState<HostDemo | null | undefined>(undefined);
  const [canManage, setCanManage] = useState(false);
  const [error, setError] = useState("");
  const backHref = `/admin/teacher-onboarding/${id}`;
  const base = `/api/teacher-onboarding/${id}/demo/${demoId}`;
  const whiteboard = useMemo<WhiteboardSource>(
    () => ({ ticketUrl: `${base}/whiteboard-ticket`, uploadUrl: `${base}/whiteboard-upload` }),
    [base],
  );

  useEffect(() => {
    if (ready && !session) router.replace(`/login?redirect=${encodeURIComponent(`/demo-room/host/${id}/${demoId}`)}`);
  }, [ready, session, router, id, demoId]);

  const load = useCallback(() => {
    fetch(`${base}/room`)
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) {
          setError(b.error ?? "Could not load this demo.");
          setDemo(null);
          return;
        }
        setDemo(b.demo);
        setCanManage(Boolean(b.can?.manage));
      })
      .catch(() => {
        setError("Could not load this demo.");
        setDemo(null);
      });
  }, [base]);

  useEffect(() => {
    if (ready && session) load();
  }, [ready, session, load]);

  if (!ready || !session || demo === undefined) {
    return (
      <div className="flex h-screen items-center justify-center bg-ink">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" aria-hidden />
      </div>
    );
  }

  if (demo === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ink p-6 text-center text-white">
        <Logo dark />
        <div className="flex max-w-md items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/80">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
        <a href={backHref} className="text-sm font-semibold underline underline-offset-4">Back to applicant</a>
      </div>
    );
  }

  async function getToken(): Promise<RoomAuth> {
    const r = await fetch(`${base}/room`, { method: "POST" });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error ?? "Could not join the classroom.");
    return b;
  }

  async function copyLink() {
    if (!demo?.teacherJoinUrl) return;
    await navigator.clipboard.writeText(demo.teacherJoinUrl).catch(() => {});
    toast.success("Teacher's join link copied");
  }

  async function resend() {
    const r = await fetch(`${base}/invite`, { method: "POST" });
    if (r.ok) toast.success(`Invite re-sent to ${demo?.teacherEmail}`);
    else toastError((await r.json().catch(() => ({}))).error ?? "Could not send the invite");
  }

  const title = ["Demo", demo.teacherName, demo.subject, demo.gradeLabel].filter(Boolean).join(" · ");

  return (
    <DemoClassroom
      title={title}
      roleLabel="Evaluator"
      displayName={session.name ?? "Evaluator"}
      getToken={getToken}
      whiteboard={whiteboard}
      onLeave={() => router.push(backHref)}
      sidePanelTitle="Scorecard"
      sidePanel={<Scorecard demo={demo} canManage={canManage} base={base} onSaved={load} />}
      lobby={
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm text-white/60">Teacher demo · evaluator view</p>
            <h1 className="mt-1 text-2xl font-bold">{demo.teacherName}</h1>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm">
            <div className="flex items-start gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#C4EE40]" aria-hidden />
              <span>
                <strong>{fmt(demo.scheduledAt)}</strong>
                {demo.durationMinutes ? ` · ${demo.durationMinutes} min` : ""}
              </span>
            </div>
            <p className="text-white/70">{[demo.subject, demo.gradeLabel, demo.topic].filter(Boolean).join(" · ") || "No subject/topic set"}</p>
            {demo.notes ? <p className="text-white/60">Notes: {demo.notes}</p> : null}
            <p className="text-xs text-white/50">Staff can enter from {fmt(demo.opensAt)} · room closes {fmt(demo.closesAt)}. The teacher can enter 15 minutes before the start.</p>
          </div>
          {canManage && demo.teacherJoinUrl ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={copyLink} className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/15">
                <Copy className="h-3.5 w-3.5" aria-hidden /> Copy teacher&apos;s join link
              </button>
              <button type="button" onClick={resend} className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/15">
                <Mail className="h-3.5 w-3.5" aria-hidden /> Re-send invite email
              </button>
            </div>
          ) : null}
        </div>
      }
    />
  );
}

function Scorecard({ demo, canManage, base, onSaved }: { demo: HostDemo; canManage: boolean; base: string; onSaved: () => void }) {
  const [ratings, setRatings] = useState<Record<string, number>>(demo.ratings ?? {});
  const [comments, setComments] = useState(demo.evaluatorComments ?? "");
  const [busy, setBusy] = useState(false);

  async function submit(result: "PASS" | "FAIL" | "REDEMO_REQUIRED") {
    setBusy(true);
    try {
      const r = await fetch(base, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result, ratings, evaluatorComments: comments || undefined }),
      });
      if (!r.ok) {
        toastError((await r.json().catch(() => ({}))).error ?? "Could not save the evaluation");
        return;
      }
      toast.success("Evaluation saved");
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  if (demo.result) {
    return (
      <div className="flex flex-col gap-3 p-5 text-sm">
        <h2 className="text-base font-semibold">Scorecard</h2>
        <p>
          Result: <strong>{demo.result.replace("_", " ")}</strong>
          {demo.evaluatorName ? ` · by ${demo.evaluatorName}` : ""}
        </p>
        {DEMO_RATING_CATEGORIES.map((c) => (
          <div key={c.key} className="flex justify-between border-b border-border py-1.5 text-xs">
            <span className="text-muted">{c.label}</span>
            <span className="font-semibold">{demo.ratings?.[c.key] ?? "—"}</span>
          </div>
        ))}
        {demo.evaluatorComments ? <p className="text-muted">{demo.evaluatorComments}</p> : null}
      </div>
    );
  }

  const avg = Object.values(ratings).filter(Boolean);
  const mean = avg.length ? (avg.reduce((a, b) => a + b, 0) / avg.length).toFixed(1) : null;

  return (
    <div className="flex flex-col gap-4 p-5 text-sm">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold">Scorecard</h2>
        {mean ? <span className="text-xs text-muted">Average {mean} / 5</span> : null}
      </div>
      <p className="text-xs text-muted">Score as you watch. Nothing is saved until you choose a result.</p>
      {DEMO_RATING_CATEGORIES.map((c) => (
        <div key={c.key} className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">{c.label}</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                disabled={!canManage}
                onClick={() => setRatings((r) => ({ ...r, [c.key]: n }))}
                aria-pressed={ratings[c.key] === n}
                className={
                  ratings[c.key] === n
                    ? "h-8 w-8 rounded-full bg-ink text-xs font-semibold text-white"
                    : "h-8 w-8 rounded-full border border-border text-xs font-semibold text-ink hover:border-ink/40 disabled:opacity-50"
                }
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
      <textarea
        className="min-h-28 rounded-xl border border-border p-3 text-sm outline-none focus:border-ink/40"
        placeholder="Observations: subject clarity, engagement, board work, pace…"
        value={comments}
        disabled={!canManage}
        onChange={(e) => setComments(e.target.value)}
      />
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => submit("PASS")} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink-soft disabled:opacity-50">
            Pass
          </button>
          <button type="button" disabled={busy} onClick={() => submit("REDEMO_REQUIRED")} className="rounded-full border border-border px-4 py-2 text-xs font-semibold hover:border-ink/40 disabled:opacity-50">
            Re-demo
          </button>
          <button type="button" disabled={busy} onClick={() => submit("FAIL")} className="rounded-full border border-border px-4 py-2 text-xs font-semibold text-error hover:border-error/40 disabled:opacity-50">
            Fail
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted">You can watch, but scoring needs the teacher onboarding manage permission.</p>
      )}
    </div>
  );
}
