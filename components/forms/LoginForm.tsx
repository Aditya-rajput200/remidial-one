"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useSession } from "@/lib/auth/SessionProvider";
import { dashboardPathForRole } from "@/lib/auth/session";
import { toast } from "@/lib/toast";
import { GoogleSignInButton } from "@/components/writer/GoogleSignInButton";

// Errors the Google callback (app/api/auth/google/callback) sends back here.
const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't available yet. Please log in with your email and password.",
  google_cancelled: "Google sign-in was cancelled.",
  invalid_state: "That sign-in attempt expired. Please try again.",
  google_failed: "We couldn't complete Google sign-in. Please try again.",
  email_unverified: "Your Google account's email address isn't verified.",
  staff_account: "Staff accounts sign in with email and password.",
  suspended: "This account has been suspended. Please contact support.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
};

// A redirect target must be an internal path ("/foo"), never a
// protocol-relative or absolute URL — otherwise `?redirect=` could be used
// to send a logged-in user off-site.
function safeRedirect(value: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, refreshSession } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const googleError = searchParams.get("error");
  const googleEmail = searchParams.get("email");

  // Landing here can mean a dashboard route just redirected us because the
  // session had expired or been revoked server-side. The SessionProvider's
  // client state doesn't know that yet (it's only updated by explicit
  // login/logout calls), so without this the header would keep showing the
  // "Dashboard" button — clicking it just bounces back here again. Re-sync
  // against the server so the header correctly falls back to "Login".
  useEffect(() => {
    refreshSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    setSubmitting(true);
    const result = await login({ email, password });
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Welcome back!");

    const redirectTo = safeRedirect(searchParams.get("redirect")) ?? dashboardPathForRole(result.session.role);
    router.push(redirectTo);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Welcome back</h2>
        <p className="text-sm text-muted">Log in to continue your learning journey.</p>
      </div>

      {googleError === "google_no_account" ? (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-ink">
          There&apos;s no Remedial One account for{" "}
          <span className="font-semibold">{googleEmail ?? "that Google account"}</span> yet.{" "}
          <Link href="/signup" className="font-semibold underline underline-offset-4">
            Create an account
          </Link>{" "}
          first, then you can use Google to log in.
        </div>
      ) : googleError && GOOGLE_ERRORS[googleError] ? (
        <div role="alert" className="rounded-2xl border border-error/30 bg-error/5 p-4 text-sm text-error">
          {GOOGLE_ERRORS[googleError]}
        </div>
      ) : null}

      <GoogleSignInButton flow="login" next={safeRedirect(searchParams.get("redirect"))} className="w-full" />

      <div className="flex items-center gap-3 text-xs text-muted-2" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        or log in with email
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <FormField label="Email address" htmlFor="login-email">
          <Input
            id="login-email"
            name="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            defaultValue={googleEmail ?? undefined}
            required
          />
        </FormField>
        <FormField label="Password" htmlFor="login-password">
          <Input id="login-password" name="password" type="password" placeholder="••••••••" autoComplete="current-password" required />
        </FormField>

        <Link href="/forgot-password" className="-mt-2 self-end text-xs font-medium text-muted underline underline-offset-4 hover:text-ink">
          Forgot password?
        </Link>

        <Button type="submit" variant="primary-lime" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Logging in…" : "Log In"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">
        New to Remedial One?{" "}
        <Link href="/signup" className="font-semibold text-ink underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  );
}
