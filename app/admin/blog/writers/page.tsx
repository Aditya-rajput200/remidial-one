"use client";

import { useState } from "react";
import { BadgeCheck, ExternalLink, UserRoundSearch } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonCardGrid } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { profileScore } from "@/lib/writers/completeness";
import { toast, toastResponseError } from "@/lib/toast";
import { cn } from "@/lib/cn";

type WriterStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

type WriterRow = {
  id: string;
  status: WriterStatus;
  slug: string;
  displayName: string;
  headline: string;
  bio: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  organization: string | null;
  location: string | null;
  yearsExperience: number | null;
  expertise: string[];
  credentials: string[];
  websiteUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  instagramUrl: string | null;
  motivation: string | null;
  sampleWorkUrl: string | null;
  trusted: boolean;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedBy: { name: string } | null;
  user: { email: string; role: string; createdAt: string; _count: { blogPostsAuthored: number } };
};

const TABS: { key: WriterStatus; label: string }[] = [
  { key: "PENDING", label: "Applications" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "SUSPENDED", label: "Suspended" },
];

function WriterCard({ writer, onChanged }: { writer: WriterRow; onChanged: () => void }) {
  const [reasonFor, setReasonFor] = useState<"reject" | "suspend" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const score = profileScore(writer);

  async function act(body: Record<string, unknown>, success: string) {
    setBusy(true);
    const res = await fetch(`/api/admin/blog/writers/${writer.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!res.ok) {
      await toastResponseError(res, "Could not update the writer.");
      return;
    }
    toast.success(success);
    setReasonFor(null);
    setReason("");
    onChanged();
  }

  const links = [
    ["LinkedIn", writer.linkedinUrl],
    ["Website", writer.websiteUrl],
    ["X", writer.twitterUrl],
    ["YouTube", writer.youtubeUrl],
    ["Instagram", writer.instagramUrl],
    ["Writing sample", writer.sampleWorkUrl],
  ].filter((l): l is [string, string] => Boolean(l[1]));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-border bg-surface">
          {writer.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={writer.avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">{writer.displayName}</h2>
            {writer.trusted ? (
              <span className="rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-semibold uppercase text-ink">Trusted</span>
            ) : null}
            {writer.user.role !== "WRITER" ? (
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold uppercase text-muted">
                {writer.user.role.toLowerCase()} account
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted">{writer.headline}</p>
          <p className="mt-1 text-xs text-muted-2">
            {writer.user.email} · applied {new Date(writer.createdAt).toLocaleDateString()} · {writer.user._count.blogPostsAuthored} published
          </p>
        </div>
        <div className="text-right">
          <div className={cn("text-xl font-semibold", score >= 75 ? "text-success" : "text-ink")}>{score}%</div>
          <div className="text-[11px] text-muted-2">profile trust</div>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {writer.jobTitle || writer.organization ? (
          <div>
            <dt className="text-xs text-muted-2">Role</dt>
            <dd className="text-ink">{[writer.jobTitle, writer.organization].filter(Boolean).join(" at ")}</dd>
          </div>
        ) : null}
        {writer.yearsExperience !== null ? (
          <div>
            <dt className="text-xs text-muted-2">Experience</dt>
            <dd className="text-ink">{writer.yearsExperience} years</dd>
          </div>
        ) : null}
        {writer.location ? (
          <div>
            <dt className="text-xs text-muted-2">Location</dt>
            <dd className="text-ink">{writer.location}</dd>
          </div>
        ) : null}
        {writer.expertise.length ? (
          <div>
            <dt className="text-xs text-muted-2">Topics</dt>
            <dd className="text-ink">{writer.expertise.join(", ")}</dd>
          </div>
        ) : null}
      </dl>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-ink">Intro, qualifications &amp; application</summary>
        <div className="mt-3 flex flex-col gap-3 text-ink/80">
          <p className="whitespace-pre-line">{writer.bio}</p>
          {writer.credentials.length ? (
            <ul className="list-disc pl-5">
              {writer.credentials.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No qualifications listed.</p>
          )}
          {writer.motivation ? (
            <p>
              <span className="font-medium text-ink">Why they want to write: </span>
              {writer.motivation}
            </p>
          ) : null}
        </div>
      </details>

      {links.length ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {links.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted hover:text-ink">
              {label} <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-amber-700">No public profile links to verify identity.</p>
      )}

      {writer.reviewNote && writer.status !== "APPROVED" ? (
        <p className="rounded-xl bg-surface p-3 text-sm text-muted">
          Note{writer.reviewedBy ? ` from ${writer.reviewedBy.name}` : ""}: {writer.reviewNote}
        </p>
      ) : null}

      {reasonFor ? (
        <div className="flex flex-col gap-2">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={
              reasonFor === "reject"
                ? "Tell them what's missing, e.g. add your qualifications and a LinkedIn link."
                : "Reason for suspension (shown to the writer)."
            }
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary-black"
              disabled={busy || reason.trim().length < 5}
              onClick={() =>
                act({ action: reasonFor, reason: reason.trim() }, reasonFor === "reject" ? "Application rejected" : "Writer suspended")
              }
            >
              {reasonFor === "reject" ? "Send rejection" : "Suspend writer"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReasonFor(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {writer.status === "PENDING" || writer.status === "REJECTED" ? (
            <>
              <Button size="sm" variant="primary-lime" disabled={busy} onClick={() => act({ action: "approve" }, "Writer approved")}>
                Approve
              </Button>
              {writer.status === "PENDING" ? (
                <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => setReasonFor("reject")}>
                  Reject
                </Button>
              ) : null}
            </>
          ) : null}
          {writer.status === "APPROVED" ? (
            <>
              <Button
                size="sm"
                variant="secondary-outline"
                disabled={busy}
                onClick={() =>
                  act(
                    { action: "set_trusted", trusted: !writer.trusted },
                    writer.trusted ? "Posts will need review again" : "Writer can now publish directly",
                  )
                }
              >
                {writer.trusted ? "Require review" : "Mark trusted (publish directly)"}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setReasonFor("suspend")}>
                Suspend
              </Button>
              <a
                href={`/blog/authors/${writer.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1 px-2 text-sm font-medium text-muted hover:text-ink"
              >
                Author page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </>
          ) : null}
          {writer.status === "SUSPENDED" ? (
            <Button size="sm" variant="secondary-outline" disabled={busy} onClick={() => act({ action: "reinstate" }, "Writer reinstated")}>
              Reinstate
            </Button>
          ) : null}
        </div>
      )}
    </Card>
  );
}

export default function AdminBlogWritersPage() {
  const [tab, setTab] = useState<WriterStatus>("PENDING");
  const { data } = useApi<{ writers: WriterRow[]; counts: Record<WriterStatus, number> }>(
    `/api/admin/blog/writers?status=${tab}`,
    { keepPreviousData: true },
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Blog writers"
        description="Guest writers apply at /write with their Google account. Approve the ones whose experience you can verify — their profile becomes the author bio on every post."
        action={
          <Button href="/write" variant="secondary-outline" className="gap-1.5">
            Writer sign-up page <ExternalLink className="h-4 w-4" aria-hidden />
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              tab === t.key ? "bg-ink text-white" : "bg-white text-ink/70 hover:text-ink",
            )}
          >
            {t.label}
            {data?.counts ? ` (${data.counts[t.key]})` : ""}
          </button>
        ))}
      </div>

      {data === undefined ? (
        <SkeletonCardGrid count={2} />
      ) : data.writers.length ? (
        <div className="grid gap-5 xl:grid-cols-2">
          {data.writers.map((w) => (
            <WriterCard key={w.id} writer={w} onChanged={() => invalidateApi("/api/admin/blog/writers")} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={tab === "PENDING" ? UserRoundSearch : BadgeCheck}
          title={tab === "PENDING" ? "No applications waiting" : "No writers here"}
          description={
            tab === "PENDING"
              ? "Share the /write page with teachers you'd like to publish. New applications show up here."
              : "Writers with this status will appear here."
          }
        />
      )}
    </div>
  );
}
