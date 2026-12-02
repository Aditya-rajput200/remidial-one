import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, BadgeCheck, FileEdit, PenLine, ShieldCheck, UserRoundCheck, Users } from "lucide-react";
import { GoogleSignInButton } from "@/components/writer/GoogleSignInButton";
import { buildMetadata } from "@/lib/seo";
import { getWriterContext, writerHomePath } from "@/lib/writers/auth";

export const metadata: Metadata = buildMetadata({
  title: "Write for Remedial One — Teachers & Subject Experts",
  description:
    "Teachers and subject experts: share what you know with students and parents. Apply with Google, build your author profile, and publish reviewed articles on the Remedial One blog.",
  path: "/write",
});

const ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't set up on this site yet. Please try again later.",
  google_cancelled: "Google sign-in was cancelled.",
  invalid_state: "That sign-in link expired. Please try again.",
  google_failed: "We couldn't complete Google sign-in. Please try again.",
  email_unverified: "Your Google account's email address isn't verified.",
  staff_account: "This email belongs to a Remedial One staff account. Sign in through the normal login and manage posts from the admin panel.",
  suspended: "This account has been suspended.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
};

const STEPS = [
  { icon: UserRoundCheck, title: "Continue with Google", body: "No new password. We only read your name, email and photo." },
  { icon: BadgeCheck, title: "Build your author profile", body: "Your experience, qualifications and public links — shown on every article you write." },
  { icon: ShieldCheck, title: "Get approved", body: "An editor reviews your application and emails you the outcome." },
  { icon: PenLine, title: "Write & submit", body: "Draft in the studio editor. Paste from Google Docs works fine." },
  { icon: FileEdit, title: "Editor review, then live", body: "An editor reviews every submission, may suggest changes, and publishes it under your name." },
];

export default async function WriteLandingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const ctx = await getWriterContext();
  // Signed-in visitors go straight to where they are in the process — unless
  // we're showing them an error from the sign-in attempt.
  if (ctx && !error) redirect(writerHomePath(ctx.profile));

  const errorMessage = error ? (ERRORS[error] ?? "Something went wrong. Please try again.") : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-ink">Remedial One Writer Studio</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl sm:leading-[1.08]">
            Teach beyond your classroom. Write for Remedial One.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            We publish practical, accurate guides for Class 3–12 students and their parents — written by people who
            actually teach. Every article carries your name, your credentials, and a link to your author page.
          </p>

          {errorMessage ? (
            <div role="alert" className="mt-6 flex gap-2 rounded-2xl border border-error/30 bg-error/5 p-4 text-sm text-error">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {errorMessage}
            </div>
          ) : null}

          <div className="mt-8 flex flex-col items-start gap-3">
            <GoogleSignInButton />
            <p className="text-xs text-muted">Already approved? The same button signs you in to your studio.</p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-white p-5">
              <Users className="h-5 w-5 text-lime-ink" aria-hidden />
              <h2 className="mt-3 font-semibold text-ink">Who we&apos;re looking for</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                School teachers, tutors, subject experts and educators with real classroom or tutoring experience in
                Maths, Science, English, Social Science, coding or exam preparation.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-white p-5">
              <BadgeCheck className="h-5 w-5 text-lime-ink" aria-hidden />
              <h2 className="mt-3 font-semibold text-ink">What you get</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                A public author page, a byline on every article, editorial support from our team, and readers who are
                actively looking for help in your subject.
              </p>
            </div>
          </div>
        </div>

        <ol className="flex flex-col gap-3 rounded-3xl border border-border bg-white p-6 shadow-card sm:p-8">
          <li className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-2">How it works</li>
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-2xl p-3 hover:bg-surface">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-lime">
                {i + 1}
              </span>
              <div>
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <s.icon className="h-4 w-4 text-muted-2" aria-hidden />
                  {s.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
