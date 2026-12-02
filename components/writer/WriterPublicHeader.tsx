"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { useSession } from "@/lib/auth/SessionProvider";

export function WriterPublicHeader() {
  const { session, logout } = useSession();
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="hidden rounded-full bg-lime-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink sm:inline">
            Writer Studio
          </span>
        </div>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/blog" className="text-muted hover:text-ink">
            Read the blog
          </Link>
          {session ? (
            <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-error">
              <LogOut className="h-4 w-4" aria-hidden />
              Sign out
            </button>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
