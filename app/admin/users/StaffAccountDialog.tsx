"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { FormField } from "@/components/ui/FormField";
import { toast } from "@/lib/toast";

export type PendingStaff = { id: string; name: string; email: string; role: string };

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  COUNSELOR: "Counsellor",
};

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issue = (data as { issues?: { message: string }[] }).issues?.[0]?.message;
    throw new Error(issue || (data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Two-step "create staff profile" flow:
 *   1. details → POST /api/admin/users (account created pending, OTP emailed)
 *   2. OTP     → POST /api/admin/users/:id/verify-otp (activated, set-password link emailed)
 * Opening it with `pending` jumps straight to step 2 for an unverified account.
 */
export function StaffAccountDialog(props: {
  open: boolean;
  pending: PendingStaff | null;
  canCreateAdmins: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  if (!props.open) return null;
  // Remount per opening so each session starts from clean state.
  return <DialogBody key={props.pending?.id ?? "new"} {...props} />;
}

function DialogBody({
  pending,
  canCreateAdmins,
  onClose,
  onChanged,
}: {
  pending: PendingStaff | null;
  canCreateAdmins: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [step, setStep] = useState<"details" | "otp">(pending ? "otp" : "details");
  const [staff, setStaff] = useState<PendingStaff | null>(pending);
  const [form, setForm] = useState({ name: "", email: "", role: "COUNSELOR", title: "" });
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function submitDetails(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = (await postJson("/api/admin/users", {
        name: form.name,
        email: form.email,
        role: form.role,
        ...(form.title.trim() ? { title: form.title.trim() } : {}),
      })) as { user: PendingStaff; otpSent: boolean; emailError?: string };
      setStaff(data.user);
      setStep("otp");
      onChanged();
      if (data.otpSent) {
        toast.success(`Verification code sent to ${data.user.email}`);
      } else {
        setError(
          data.emailError === "not_configured"
            ? "Profile created, but email isn't configured on this server (RESEND_API_KEY), so no code was sent."
            : "Profile created, but the verification email failed. Use “Resend code”.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the profile.");
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(e: FormEvent) {
    e.preventDefault();
    if (!staff) return;
    setBusy(true);
    setError("");
    try {
      const data = (await postJson(`/api/admin/users/${staff.id}/verify-otp`, { otp })) as {
        setPasswordEmailSent: boolean;
      };
      toast.success(
        data.setPasswordEmailSent
          ? `${staff.name} is verified — a set-password link was emailed to them.`
          : `${staff.name} is verified. The set-password email failed; they can use “Forgot password”.`,
      );
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!staff) return;
    setBusy(true);
    setError("");
    try {
      await postJson(`/api/admin/users/${staff.id}/resend-otp`);
      setOtp("");
      toast.success(`New code sent to ${staff.email}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink/40" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-lift">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="absolute right-4 top-4 rounded-full p-1 text-muted hover:bg-surface hover:text-ink"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {step === "details" ? (
          <form onSubmit={submitDetails} className="flex flex-col gap-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">Add staff member</h2>
              <p className="mt-1 text-sm text-muted">
                We&apos;ll email a 6-digit code to verify their address. The account activates once you enter it.
              </p>
            </div>
            <FormField label="Full name" htmlFor="staff-name">
              <Input
                id="staff-name"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </FormField>
            <FormField label="Email" htmlFor="staff-email">
              <Input
                id="staff-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>
            <FormField
              label="Role"
              htmlFor="staff-role"
              hint={canCreateAdmins ? undefined : "Only a Super Admin can create Admin accounts."}
            >
              <Select id="staff-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="COUNSELOR">Counsellor</option>
                {canCreateAdmins ? <option value="ADMIN">Admin</option> : null}
                {canCreateAdmins ? <option value="SUPER_ADMIN">Super Admin</option> : null}
              </Select>
            </FormField>
            <FormField label="Job title (optional)" htmlFor="staff-title">
              <Input
                id="staff-title"
                maxLength={120}
                placeholder="e.g. Senior Academic Counsellor"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </FormField>
            {error ? <p className="text-sm font-medium text-error">{error}</p> : null}
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create & send code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={submitOtp} className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-full bg-surface p-2">
                <MailCheck className="h-5 w-5 text-ink" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-ink">Verify email</h2>
                <p className="mt-1 text-sm text-muted">
                  Enter the 6-digit code sent to <span className="font-medium text-ink">{staff?.email}</span>
                  {staff ? ` for ${staff.name} (${ROLE_LABEL[staff.role] ?? staff.role})` : ""}.
                </p>
              </div>
            </div>
            <FormField label="Verification code" htmlFor="staff-otp">
              <Input
                id="staff-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                pattern="\d{6}"
                placeholder="••••••"
                className="text-center text-xl tracking-[0.5em]"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </FormField>
            {error ? <p className="text-sm font-medium text-error">{error}</p> : null}
            <Button type="submit" disabled={busy || otp.length !== 6}>
              {busy ? "Verifying…" : "Verify & activate"}
            </Button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={resend} disabled={busy} className="font-medium text-ink underline">
                Resend code
              </button>
              <button type="button" onClick={onClose} disabled={busy} className="text-muted hover:text-ink">
                Verify later
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
