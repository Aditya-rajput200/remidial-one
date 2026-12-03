"use client";

import { use, useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Info, MonitorUp } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { DemoClassroom, type RoomAuth } from "@/components/session/DemoClassroom";
import type { WhiteboardSource } from "@/components/whiteboard/source";

type Lobby = {
  teacherName: string;
  scheduledAt: string;
  durationMinutes: number | null;
  subject: string | null;
  gradeLabel: string | null;
  topic: string | null;
  opensAt: string;
  closesAt: string;
};

function fmt(d: string) {
  return new Date(d).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" });
}

/** Applicant teacher's no-login demo classroom (link from the scheduling email). */
export default function TeacherDemoRoomPage(props: PageProps<"/demo-room/[token]">) {
  const { token } = use(props.params);
  const [lobby, setLobby] = useState<Lobby | null | undefined>(undefined);
  const [loadError, setLoadError] = useState("");
  const [left, setLeft] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const whiteboard = useMemo<WhiteboardSource>(() => {
    const base = `/api/demo-room/${encodeURIComponent(token)}`;
    return { ticketUrl: `${base}/whiteboard-ticket`, uploadUrl: `${base}/whiteboard-upload` };
  }, [token]);

  useEffect(() => {
    fetch(`/api/demo-room/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) {
          setLoadError(b.error ?? "This demo link is invalid.");
          setLobby(null);
          return;
        }
        setLobby(b.demo);
      })
      .catch(() => {
        setLoadError("Could not load your demo class. Check your connection and refresh.");
        setLobby(null);
      });
  }, [token]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (lobby === undefined) {
    return (
      <div className="flex h-screen items-center justify-center bg-ink">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" aria-hidden />
      </div>
    );
  }

  if (lobby === null || left) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ink p-6 text-center text-white">
        <Logo dark />
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-6">
          {left ? <CheckCircle2 className="h-8 w-8 text-[#C4EE40]" aria-hidden /> : <Info className="h-8 w-8 text-white/60" aria-hidden />}
          <p className="text-base font-semibold">{left ? "You left the demo classroom" : "Can't open this demo"}</p>
          <p className="text-sm text-white/70">
            {left
              ? "Thank you! Our team will share the outcome of your demo by email. If you left by mistake, you can rejoin while the class is still on."
              : loadError}
          </p>
          {left ? (
            <button
              type="button"
              onClick={() => setLeft(false)}
              className="mt-2 rounded-full bg-[#C4EE40] px-5 py-2 text-sm font-semibold text-black hover:brightness-95"
            >
              Rejoin
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const opensAt = new Date(lobby.opensAt).getTime();
  const closed = now > new Date(lobby.closesAt).getTime();
  const notOpenYet = now < opensAt;
  const title = ["Demo class", lobby.subject, lobby.gradeLabel].filter(Boolean).join(" · ");

  async function getToken(): Promise<RoomAuth> {
    const r = await fetch(`/api/demo-room/${encodeURIComponent(token)}`, { method: "POST" });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error ?? "Could not join the classroom.");
    return b;
  }

  return (
    <DemoClassroom
      title={title}
      roleLabel="Teacher"
      displayName={lobby.teacherName}
      getToken={getToken}
      whiteboard={whiteboard}
      onLeave={() => setLeft(true)}
      lobby={
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm text-white/60">Hi {lobby.teacherName},</p>
            <h1 className="mt-1 text-2xl font-bold">Your demo class</h1>
          </div>
          <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2 sm:col-span-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#C4EE40]" aria-hidden />
              <span>
                <strong>{fmt(lobby.scheduledAt)}</strong>
                {lobby.durationMinutes ? ` · ${lobby.durationMinutes} min` : ""}
              </span>
            </div>
            {lobby.subject ? <Detail label="Subject" value={lobby.subject} /> : null}
            {lobby.gradeLabel ? <Detail label="Class" value={lobby.gradeLabel} /> : null}
            {lobby.topic ? <Detail label="Topic" value={lobby.topic} /> : null}
          </div>
          {closed ? (
            <Notice>This demo class has ended. If you missed it, please reply to the scheduling email and we&apos;ll arrange another slot.</Notice>
          ) : notOpenYet ? (
            <Notice>
              The classroom opens at <strong>{new Date(opensAt).toLocaleTimeString("en-IN", { timeStyle: "short" })}</strong> on{" "}
              {new Date(opensAt).toLocaleDateString("en-IN", { dateStyle: "medium" })} (15 minutes before the start). You can test your camera and microphone below now.
            </Notice>
          ) : (
            <Notice tone="go">The classroom is open. Our evaluator will join you here.</Notice>
          )}
          <div className="flex items-start gap-2 text-xs text-white/60">
            <MonitorUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>Teach exactly as you would a real student: use the Whiteboard (write, draw, add a PDF or image, then “Present”) or “Share screen” for slides.</span>
          </div>
        </div>
      }
    />
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-white/50">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function Notice({ children, tone }: { children: React.ReactNode; tone?: "go" }) {
  return (
    <div
      className={
        tone === "go"
          ? "rounded-xl border border-[#C4EE40]/40 bg-[#C4EE40]/10 p-4 text-sm text-white"
          : "rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/80"
      }
    >
      {children}
    </div>
  );
}
