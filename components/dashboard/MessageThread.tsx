"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { MessageDto } from "@/lib/messages/dto";
import { MESSAGE_MAX_LENGTH } from "@/lib/messages/dto";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function MessageThread({
  counterpartName,
  subjectName,
  messages,
  loading,
  onSend,
}: {
  counterpartName: string;
  subjectName?: string | null;
  messages: MessageDto[];
  loading?: boolean;
  /** Resolves false when the send failed, so the composer can keep the draft. */
  onSend: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view as the thread loads and grows.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setError("");
    const ok = await onSend(body);
    setSending(false);
    if (ok) setDraft("");
    else setError("Message not sent. Try again.");
  }

  return (
    <div className="flex h-full min-h-[480px] flex-col rounded-2xl border border-border bg-white">
      <div className="border-b border-border p-4">
        <h3 className="text-sm font-semibold text-ink">{counterpartName}</h3>
        {subjectName ? <p className="text-xs text-muted">{subjectName}</p> : null}
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {loading ? (
          <p className="py-8 text-center text-sm text-muted">Loading conversation…</p>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No messages yet — say hello to start the conversation.</p>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={cn("flex", message.fromSelf ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  message.fromSelf ? "bg-ink text-white" : "bg-surface text-ink",
                )}
              >
                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                <p className={cn("mt-1 text-[10px]", message.fromSelf ? "text-white/50" : "text-muted-2")}>
                  {formatTime(message.createdAt)}
                  {message.fromSelf && message.readAt ? " · read" : ""}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-1.5 border-t border-border p-3">
        <div className="flex items-center gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MESSAGE_MAX_LENGTH}
            placeholder="Type a message..."
            aria-label={`Message ${counterpartName}`}
            className="h-11 flex-1 rounded-full border border-border bg-white px-4 text-sm text-ink placeholder:text-muted-2 focus:border-ink/40 focus:outline-none"
          />
          <Button type="submit" size="sm" variant="primary-lime" className="!px-3.5" disabled={sending || !draft.trim()}>
            <Send className="h-4 w-4" aria-hidden />
            <span className="sr-only">Send</span>
          </Button>
        </div>
        {error ? (
          <p role="alert" className="px-2 text-xs font-medium text-error">
            {error}
          </p>
        ) : null}
      </form>
    </div>
  );
}
