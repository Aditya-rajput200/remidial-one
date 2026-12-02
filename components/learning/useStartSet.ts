"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

/** Starts a generated set (POST /api/student/practice) and opens the player. */
export function useStartSet() {
  const router = useRouter();
  const [starting, setStarting] = useState<string | null>(null);

  async function start(key: string, body: Record<string, unknown>) {
    setStarting(key);
    const res = await fetch("/api/student/practice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapterIds: [], topicIds: [], ...body }),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { attemptId?: string; shortfall?: number; error?: string } | null;
    if (!res?.ok || !json?.attemptId) {
      setStarting(null);
      toast.error(json?.error ?? "Couldn't start. Please try again.");
      return;
    }
    if (json.shortfall) toast.message(`${json.shortfall} fewer questions than planned — the question bank is still growing.`);
    router.push(`/assessment/${json.attemptId}/take`);
  }

  return { start, starting };
}
