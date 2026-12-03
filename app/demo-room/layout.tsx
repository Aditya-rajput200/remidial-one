import type { Metadata } from "next";
import type { ReactNode } from "react";

// Teacher demo classroom — full-screen, never indexed. The applicant side is
// reachable without login (signed link); the host side checks the session.
export const metadata: Metadata = {
  title: "Demo classroom — Remedial One",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function DemoRoomLayout({ children }: { children: ReactNode }) {
  return children;
}
