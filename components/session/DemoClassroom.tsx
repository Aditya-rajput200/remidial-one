"use client";

import "@livekit/components-styles";
import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { LiveKitRoom, PreJoin, RoomAudioRenderer, type LocalUserChoices } from "@livekit/components-react";
import { Info, PanelRightClose, PanelRightOpen, PencilRuler, X } from "lucide-react";
import clsx from "clsx";
import { Logo } from "@/components/layout/Logo";
import { SessionSoundCues } from "@/components/session/SessionSoundCues";
import { VideoStage } from "@/components/session/VideoStage";
import { useWhiteboardStore } from "@/components/whiteboard/state/whiteboardStore";
import type { WhiteboardSource } from "@/components/whiteboard/source";

// Konva touches the DOM at import time — never render it during SSR.
const WhiteboardPanel = dynamic(
  () => import("@/components/whiteboard/WhiteboardPanel").then((m) => m.WhiteboardPanel),
  { ssr: false },
);

export type RoomAuth = { token: string; serverUrl: string };

type Props = {
  /** Shown in the header, e.g. "Demo class · Physics · Class 10". */
  title: string;
  /** Small pill next to the title ("Evaluator", "Teacher"). */
  roleLabel?: string;
  /** Pre-fills the device check; the name shown in the room comes from the server token. */
  displayName: string;
  /** Called when the user clicks "Join classroom" after the device check. Resolve with the LiveKit token or throw with a readable message. */
  getToken: () => Promise<RoomAuth>;
  /** The demo's whiteboard endpoints. Must be a stable (memoized) object. */
  whiteboard: WhiteboardSource;
  /** Shown above the device check (schedule, instructions). */
  lobby?: ReactNode;
  /** Optional right-hand panel inside the room (the evaluator's scorecard). */
  sidePanel?: ReactNode;
  sidePanelTitle?: string;
  onLeave: () => void;
};

/**
 * The teacher-demo classroom. After a LiveKit device check it is the same
 * room as a real class (app/session/[id]/room/page.tsx): the same video stage
 * (grid, avatars, screen-share spotlight, mic / camera / share controls), the
 * same whiteboard (pages, tools, PDF/image insert, laser, lock, Present) with
 * the same layout rules — the video shrinks to a corner PiP while the board
 * is open, a presenter forces the board open for everyone, and opening the
 * board nudges the other side with a banner. Used by both sides of a demo:
 * the applicant at /demo-room/<token> and staff at /demo-room/host/….
 */
export function DemoClassroom({
  title,
  roleLabel,
  displayName,
  getToken,
  whiteboard,
  lobby,
  sidePanel,
  sidePanelTitle,
  onLeave,
}: Props) {
  const [choices, setChoices] = useState<LocalUserChoices | null>(null);
  const [auth, setAuth] = useState<RoomAuth | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [boardActive, setBoardActive] = useState(false);

  // Same whiteboard/video interplay as the real class room — see the
  // comments in app/session/[id]/room/page.tsx for the reasoning.
  const presenterId = useWhiteboardStore((s) => s.presenterId);
  const peerBoardOpenEvent = useWhiteboardStore((s) => s.peerBoardOpenEvent);
  const dismissPeerBoardOpen = useWhiteboardStore((s) => s.dismissPeerBoardOpen);
  const isBoardActive = boardActive || Boolean(presenterId);

  useEffect(() => {
    if (isBoardActive) dismissPeerBoardOpen();
  }, [isBoardActive, dismissPeerBoardOpen]);

  async function join(values: LocalUserChoices) {
    setError("");
    setJoining(true);
    try {
      const a = await getToken();
      setChoices(values);
      setAuth(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join the classroom.");
    } finally {
      setJoining(false);
    }
  }

  const inRoom = Boolean(auth && choices);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-ink text-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <Logo dark />
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{title}</span>
          {roleLabel ? (
            <span className="shrink-0 rounded-full border border-white/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white/70">
              {roleLabel}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          {inRoom ? (
            <button
              type="button"
              onClick={() => setBoardActive((active) => !active)}
              disabled={Boolean(presenterId)}
              title={presenterId ? "Someone is presenting — you'll return to video once they stop" : undefined}
              aria-pressed={isBoardActive}
              className={clsx(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                isBoardActive ? "bg-[#C4EE40] text-black" : "bg-white/10 text-white/70 hover:text-white",
              )}
            >
              <PencilRuler className="h-3.5 w-3.5" aria-hidden />
              Whiteboard
            </button>
          ) : null}
          {inRoom && sidePanel ? (
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              aria-pressed={panelOpen}
              className={clsx(
                "hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors md:flex",
                panelOpen ? "bg-white text-black" : "bg-white/10 text-white/70 hover:text-white",
              )}
            >
              {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" aria-hidden /> : <PanelRightOpen className="h-3.5 w-3.5" aria-hidden />}
              {sidePanelTitle ?? "Panel"}
            </button>
          ) : null}
          <button type="button" onClick={onLeave} className="text-sm font-medium text-white/70 hover:text-white">
            Leave
          </button>
        </div>
      </header>

      {inRoom && auth && choices ? (
        <div className="flex min-h-0 flex-1">
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {/* LiveKitRoom stays mounted whatever the layout — only its
                wrapper changes size — so opening the board never drops the call. */}
            <div
              className={
                isBoardActive
                  ? "absolute bottom-4 right-4 z-30 h-52 w-[291px] cursor-pointer overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/10 transition-all"
                  : "flex min-h-0 flex-1 flex-col"
              }
              onClick={isBoardActive && !presenterId ? () => setBoardActive(false) : undefined}
              role={isBoardActive ? "button" : undefined}
              aria-label={isBoardActive ? "Show full video" : undefined}
            >
              <LiveKitRoom
                token={auth.token}
                serverUrl={auth.serverUrl}
                audio={choices.audioEnabled ? { deviceId: choices.audioDeviceId || undefined } : false}
                video={choices.videoEnabled ? { deviceId: choices.videoDeviceId || undefined } : false}
                connect
                data-lk-theme="default"
                style={{ display: "flex", flexDirection: "column", flex: "1 1 0%", minHeight: 0 }}
                onDisconnected={onLeave}
              >
                <VideoStage compact={isBoardActive} onUseWhiteboard={() => setBoardActive(true)} />
                <RoomAudioRenderer />
                <SessionSoundCues />
              </LiveKitRoom>
            </div>

            <div className={isBoardActive ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              <WhiteboardPanel source={whiteboard} active={isBoardActive} />
            </div>

            {!isBoardActive && peerBoardOpenEvent && (
              <div className="pointer-events-none absolute inset-x-0 top-4 z-40 flex justify-center">
                <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-[#C4EE40] py-2 pl-4 pr-2 text-sm font-medium text-black shadow-lg">
                  <PencilRuler className="h-4 w-4 shrink-0" aria-hidden />
                  {peerBoardOpenEvent.isMentor ? "The teacher" : "The evaluator"} opened the whiteboard
                  <button
                    type="button"
                    onClick={() => {
                      setBoardActive(true);
                      dismissPeerBoardOpen();
                    }}
                    className="rounded-full bg-black px-3 py-1 text-xs font-semibold text-white hover:bg-black/80"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={dismissPeerBoardOpen}
                    aria-label="Dismiss"
                    className="rounded-full p-1 text-black/60 hover:bg-black/10 hover:text-black"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            )}
          </div>
          {sidePanel && panelOpen ? (
            <aside className="hidden w-[340px] shrink-0 overflow-y-auto border-l border-white/10 bg-white text-ink md:block">{sidePanel}</aside>
          ) : null}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-8">
            {lobby}
            {error ? (
              <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/80">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            ) : null}
            <div
              data-lk-theme="default"
              className={clsx(
                "rounded-2xl border border-white/10 bg-black/30 p-4",
                // The name comes from the server-issued token, so hide PreJoin's free-text name box.
                "[&_.lk-username-container_input]:hidden [&_.lk-prejoin]:mx-auto [&_.lk-prejoin]:w-full [&_.lk-prejoin]:max-w-xl",
                joining && "pointer-events-none opacity-60",
              )}
            >
              <p className="mb-3 text-center text-sm text-white/70">Check your camera and microphone, then join.</p>
              <PreJoin
                defaults={{ username: displayName, videoEnabled: true, audioEnabled: true }}
                persistUserChoices
                onValidate={() => true}
                onSubmit={join}
                joinLabel={joining ? "Joining…" : "Join classroom"}
                micLabel="Microphone"
                camLabel="Camera"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
