"use client";

import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import type { ThreadDetailDto, ThreadSummaryDto } from "@/lib/messages/dto";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ThreadList } from "@/components/dashboard/ThreadList";
import { MessageThread } from "@/components/dashboard/MessageThread";
import { SkeletonThreads } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { toastError } from "@/lib/toast";

/**
 * The messages page for both the student and the teacher dashboard — the API
 * resolves the viewer from the session, so the only difference between the
 * two is the copy. Conversations are addressed by the counterpart's profile
 * id (see lib/messages/dto.ts): an assigned pair who have never spoken
 * appear in the list before any thread row exists.
 */
export function MessagesView({
  title,
  description,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const { data: inbox, mutate: mutateInbox } = useApi<{ threads: ThreadSummaryDto[] }>("/api/messages");
  // Only the explicit choice is state. Which conversation is *open* is
  // derived, so the newest one opens on first load and a counterpart who
  // disappears between refreshes (unassigned) can't leave a dangling
  // selection — no state sync in an effect.
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const threads = inbox?.threads;
  const activeId =
    selectedId && threads?.some((thread) => thread.counterpartId === selectedId)
      ? selectedId
      : (threads?.[0]?.counterpartId ?? null);

  const threadKey = activeId ? `/api/messages/${activeId}` : null;
  const { data: detail } = useApi<{ thread: ThreadDetailDto }>(threadKey);

  // Opening a thread marks it read server-side; clear the badge to match.
  useEffect(() => {
    if (!detail || !activeId) return;
    mutateInbox((prev) =>
      prev
        ? {
            threads: prev.threads.map((thread) =>
              thread.counterpartId === activeId ? { ...thread, unreadCount: 0 } : thread,
            ),
          }
        : prev,
    );
    // mutateInbox is stable per key; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, activeId]);

  if (!threads) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={title} description={description} />
        <SkeletonThreads />
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={title} description={description} />
        <EmptyState icon={MessageSquare} title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  const active = threads.find((thread) => thread.counterpartId === activeId) ?? threads[0];
  const thread = detail?.thread;

  async function handleSend(body: string): Promise<boolean> {
    if (!activeId) return false;
    try {
      await fetchJson(`/api/messages/${activeId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
    } catch (error) {
      toastError(error, "Message not sent. Try again.");
      return false;
    }
    // Refetch rather than splice the response in: the server owns ordering,
    // read state and the inbox preview. The prefix covers both the inbox and
    // this thread's own key, and only on-screen keys are refetched.
    invalidateApi("/api/messages");
    return true;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <ThreadList threads={threads} activeCounterpartId={active.counterpartId} onSelect={setSelectedId} />
        <MessageThread
          counterpartName={thread?.counterpartName ?? active.counterpartName}
          subjectName={thread?.subjectName ?? active.subjectName}
          messages={thread?.messages ?? []}
          loading={!thread}
          onSend={handleSend}
        />
      </div>
    </div>
  );
}
