import type { ReactNode } from "react";
import Link from "next/link";
import { WriterPublicHeader } from "@/components/writer/WriterPublicHeader";

// Landing + application pages of the writer studio. The signed-in studio
// itself lives in app/write/(studio) with the dashboard shell.
export default function WriterPublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <WriterPublicHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-white py-6 text-center text-xs text-muted">
        Remedial One Writer Studio · Questions? Write to us via the{" "}
        <Link href="/contact" className="underline underline-offset-4">
          contact page
        </Link>
        .
      </footer>
    </div>
  );
}
