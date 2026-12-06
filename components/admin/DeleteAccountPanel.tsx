"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { invalidateApi } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";

type Summary = {
  user: { id: string; name: string; email: string; role: string };
  removed: Record<string, number>;
  reassignedToYou: Record<string, number>;
};

/**
 * "Delete permanently" for a student / teacher. Step 1 loads a dry-run preview
 * (exactly what would be removed — nothing changes); step 2 needs the account
 * email typed to confirm. Needs the users.delete permission (super admin by
 * default) — others get a clear error from the API.
 */
export function DeleteAccountPanel({
  userId,
  label,
  redirectTo,
  listKey,
}: {
  userId: string;
  /** "student" / "teacher" — wording only. */
  label: string;
  /** Where to go after a successful delete (the list page). */
  redirectTo: string;
  /** Cached list API to refresh after delete. */
  listKey: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [typed, setTyped] = useState("");

  async function openPreview() {
    setOpen(true);
    setLoading(true);
    setSummary(null);
    setTyped("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/purge`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not prepare the delete.");
      setSummary(body.summary);
    } catch (error) {
      toastError(error, "Could not prepare the delete.");
      setOpen(false);
    } finally {
      setLoading(false);
    }
  }

  async function confirmDelete() {
    if (!summary) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/purge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmEmail: typed }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not delete this account.");
      toast.success(`${summary.user.name} and their data were deleted`);
      invalidateApi(listKey);
      router.push(redirectTo);
    } catch (error) {
      toastError(error, "Could not delete this account.");
    } finally {
      setDeleting(false);
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="ghost" className="gap-1.5 text-error hover:bg-error-soft" onClick={openPreview}>
        <Trash2 className="h-4 w-4" aria-hidden /> Delete permanently
      </Button>
    );
  }

  const removed = Object.entries(summary?.removed ?? {});
  const reassigned = Object.entries(summary?.reassignedToYou ?? {});
  const matches = summary && typed.trim().toLowerCase() === summary.user.email.toLowerCase();

  return (
    <div className="flex w-full flex-col gap-4 rounded-2xl border border-error/30 bg-error-soft p-5 text-sm text-ink">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden />
        <div>
          <p className="font-semibold">Permanently delete this {label} and all their data?</p>
          <p className="mt-0.5 text-muted">This can&apos;t be undone. If you only want to stop them using the platform, suspend them instead.</p>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Checking what will be deleted…
        </p>
      ) : summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-error">Will be deleted</p>
              <ul className="mt-1.5 flex flex-col gap-0.5">
                {removed.map(([k, n]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span>{k}</span>
                    <span className="tabular-nums font-semibold">{n}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">Plus everything else personal to them (profile, attendance, homework, reports, notifications…).</p>
            </div>
            {reassigned.length ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Kept, moved to your account</p>
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {reassigned.map(([k, n]) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span>{k}</span>
                      <span className="tabular-nums font-semibold">{n}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted">Shared content other people still use isn&apos;t deleted.</p>
              </div>
            ) : null}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">
              Type <strong className="font-mono text-ink">{summary.user.email}</strong> to confirm
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="h-11 rounded-xl border border-border bg-white px-3 font-mono text-sm outline-none focus:border-error/60"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="gap-1.5 bg-error text-white hover:bg-error/90"
              disabled={!matches || deleting}
              onClick={confirmDelete}
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
              Delete permanently
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={deleting}>
              Cancel
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
