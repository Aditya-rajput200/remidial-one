"use client";

import Link from "next/link";
import { CheckCircle2, ExternalLink, FileText, MessageSquareWarning, PenLine, Send, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { SkeletonList, SkeletonStatCards } from "@/components/dashboard/DashboardSkeletons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PostStatusBadge } from "@/components/writer/PostStatusBadge";
import { useWriterStudio } from "@/components/writer/WriterStudioContext";
import { useApi } from "@/lib/client/apiCache";
import { profileChecks, profileScore, type ProfileForScore } from "@/lib/writers/completeness";
import type { WriterPostRow } from "@/lib/writers/types";

const GUIDELINES = [
  "Write from first-hand experience: what you've seen work with real students.",
  "Show your working — worked examples, sample answers, common mistakes.",
  "Cite sources for facts, dates, marks schemes and exam patterns (CBSE/NCERT/ICSE sites).",
  "One clear H2 per idea; answer the reader's question in the first paragraph.",
  "Original work only: no copied or unedited AI-generated text.",
];

export default function WriterDashboardPage() {
  const studio = useWriterStudio();
  const { data } = useApi<{ posts: WriterPostRow[] }>("/api/writer/posts");
  const { data: profileData } = useApi<{ profile: ProfileForScore | null }>("/api/writer/profile");
  const posts = data?.posts;

  const count = (s: WriterPostRow["status"]) => posts?.filter((p) => p.status === s).length ?? 0;
  const needsChanges = posts?.filter((p) => p.status === "CHANGES_REQUESTED") ?? [];
  const score = profileData?.profile ? profileScore(profileData.profile) : null;
  const missing = profileData?.profile ? profileChecks(profileData.profile).filter((c) => !c.done) : [];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Hi, ${studio.displayName.split(" ")[0]}`}
        description={
          studio.trusted
            ? "Write and publish — your posts go live on the blog straight away."
            : "Write, submit for review, and track your published articles."
        }
        action={
          <Button href="/write/new" variant="primary-lime" className="gap-1.5">
            <PenLine className="h-4 w-4" aria-hidden />
            Write a post
          </Button>
        }
      />

      {posts ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={CheckCircle2} label="Published" value={count("PUBLISHED")} />
          <StatCard icon={Send} label="In review" value={count("IN_REVIEW")} />
          <StatCard icon={MessageSquareWarning} label="Changes requested" value={count("CHANGES_REQUESTED")} />
          <StatCard icon={FileText} label="Drafts" value={count("DRAFT")} />
        </div>
      ) : (
        <SkeletonStatCards count={4} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          {needsChanges.length ? (
            <Card className="border-error/30">
              <h2 className="flex items-center gap-2 font-semibold text-ink">
                <MessageSquareWarning className="h-4 w-4 text-error" aria-hidden />
                Your editor asked for changes
              </h2>
              <ul className="mt-4 flex flex-col divide-y divide-border">
                {needsChanges.map((p) => (
                  <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{p.title}</p>
                      {p.reviewNote ? <p className="mt-1 text-sm text-muted">“{p.reviewNote}”</p> : null}
                    </div>
                    <Button href={`/write/posts/${p.id}`} size="sm" variant="secondary-outline">
                      Revise
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-ink">Recent posts</h2>
              <Link href="/write/posts" className="text-sm font-medium text-muted hover:text-ink">
                View all
              </Link>
            </div>
            {posts === undefined ? (
              <div className="mt-4">
                <SkeletonList rows={3} />
              </div>
            ) : posts.length ? (
              <ul className="mt-4 flex flex-col divide-y divide-border">
                {posts.slice(0, 6).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/write/posts/${p.id}`} className="block truncate font-medium text-ink hover:underline">
                        {p.title}
                      </Link>
                      <p className="text-xs text-muted">
                        {p.wordCount.toLocaleString()} words · updated {new Date(p.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <PostStatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-center">
                <p className="font-medium text-ink">No posts yet</p>
                <p className="mt-1 text-sm text-muted">Start with a topic you teach every week — it&apos;s where your experience shows most.</p>
                <Button href="/write/new" size="sm" variant="primary-lime" className="mt-4">
                  Write your first post
                </Button>
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="font-semibold text-ink">Author profile</h2>
            {score === null ? (
              <p className="mt-2 text-sm text-muted">Loading…</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">Trust score: <span className="font-semibold text-ink">{score}%</span></p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${score}%` }} />
                </div>
                {missing.length ? (
                  <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
                    {missing.slice(0, 3).map((m) => (
                      <li key={m.key}>• {m.label}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-success">Your profile has every trust signal we look for.</p>
                )}
              </>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button href="/write/profile" size="sm" variant="secondary-outline">
                Edit profile
              </Button>
              <a
                href={`/blog/authors/${studio.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 px-2 text-sm font-medium text-muted hover:text-ink"
              >
                Public page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <Sparkles className="h-4 w-4 text-lime-ink" aria-hidden />
              What gets approved fastest
            </h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm text-ink/80">
              {GUIDELINES.map((g) => (
                <li key={g} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-ink" aria-hidden />
                  {g}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
