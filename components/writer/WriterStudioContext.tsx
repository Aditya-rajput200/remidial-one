"use client";

import { createContext, useContext, type ReactNode } from "react";

export type WriterStudioInfo = {
  displayName: string;
  slug: string;
  trusted: boolean;
};

const Ctx = createContext<WriterStudioInfo | null>(null);

/** Seeded by app/write/(studio)/layout.tsx after the approval check. */
export function WriterStudioProvider({ value, children }: { value: WriterStudioInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWriterStudio(): WriterStudioInfo {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWriterStudio must be used inside the writer studio layout");
  return v;
}
