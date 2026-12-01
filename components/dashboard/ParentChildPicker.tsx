"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/lib/client/apiCache";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { UsersRound } from "lucide-react";
import { cn } from "@/lib/cn";

export type ParentChild = { id: string; name: string; grade: string | null; board: string | null };

const KEY = "r1:parent:child";

/**
 * Loads the parent's linked children and renders a switcher when there's more
 * than one. The choice persists across parent pages for the tab session.
 */
export function useParentChildren() {
  const { data } = useApi<{ children: ParentChild[] }>("/api/parent/children");
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    if (!data || selected) return;
    let saved: string | null = null;
    try {
      saved = sessionStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    const pick = data.children.find((c) => c.id === saved)?.id ?? data.children[0]?.id ?? null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pick a default once the list loads
    setSelected(pick);
  }, [data, selected]);

  function choose(id: string) {
    setSelected(id);
    try {
      sessionStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
  }
  return { children: data?.children, selectedId: selected, choose };
}

export function ParentChildPicker({
  childList,
  selectedId,
  onChoose,
}: {
  childList: ParentChild[] | undefined;
  selectedId: string | null;
  onChoose: (id: string) => void;
}) {
  if (!childList) return <Skeleton className="h-10 w-64 rounded-full" />;
  if (childList.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title="No children linked yet"
        description="Your counsellor links your child's account to yours during enrolment. Contact us if you expected to see someone here."
      />
    );
  }
  if (childList.length === 1) return null;
  return (
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-white p-1" role="tablist" aria-label="Choose a child">
      {childList.map((c) => (
        <button
          key={c.id}
          type="button"
          role="tab"
          aria-selected={c.id === selectedId}
          onClick={() => onChoose(c.id)}
          className={cn(
            "whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium",
            c.id === selectedId ? "bg-ink text-white" : "text-muted hover:text-ink",
          )}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}
