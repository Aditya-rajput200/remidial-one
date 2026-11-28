"use client";

import type { ThreadSummaryDto } from "@/lib/messages/dto";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";

export function ThreadList({
  threads,
  activeCounterpartId,
  onSelect,
}: {
  threads: ThreadSummaryDto[];
  activeCounterpartId: string | null;
  onSelect: (counterpartId: string) => void;
}) {
  return (
    <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
      {threads.map((thread) => (
        <button
          key={thread.counterpartId}
          type="button"
          onClick={() => onSelect(thread.counterpartId)}
          aria-current={activeCounterpartId === thread.counterpartId ? "true" : undefined}
          className={cn(
            "flex items-center gap-3 p-4 text-left transition-colors duration-150",
            activeCounterpartId === thread.counterpartId ? "bg-surface" : "hover:bg-surface",
          )}
        >
          <Avatar src={thread.counterpartAvatarUrl} alt="" size="sm" className="border-0 shadow-none" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{thread.counterpartName}</p>
            <p className="truncate text-xs text-muted">
              {thread.lastMessage
                ? `${thread.lastMessage.fromSelf ? "You: " : ""}${thread.lastMessage.body}`
                : thread.subjectName
                  ? `${thread.subjectName} — no messages yet`
                  : "No messages yet"}
            </p>
          </div>
          {thread.unreadCount > 0 ? (
            <span
              className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white"
              aria-label={`${thread.unreadCount} unread`}
            >
              {thread.unreadCount}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
