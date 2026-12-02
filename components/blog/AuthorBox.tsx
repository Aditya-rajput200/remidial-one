import Link from "next/link";
import { Award, BriefcaseBusiness, ExternalLink, MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import type { Byline } from "@/lib/blog/byline";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function AuthorAvatar({ byline, size = "md" }: { byline: Pick<Byline, "name" | "avatarUrl">; size?: "sm" | "md" | "lg" }) {
  return (
    <Avatar
      src={byline.avatarUrl}
      alt={byline.name}
      size={size}
      fallback={
        <span className="flex h-full w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-lime">
          {initials(byline.name)}
        </span>
      }
    />
  );
}

/**
 * "About the author" card at the end of a post. Everything here mirrors the
 * Person JSON-LD on the page — a real name, what they do, how long they've
 * done it, their credentials, and profiles a reader can verify.
 */
export function AuthorBox({ byline, postCount }: { byline: Byline; postCount?: number }) {
  const facts: { icon: typeof Award; text: string }[] = [];
  if (byline.jobTitle || byline.organization) {
    facts.push({
      icon: BriefcaseBusiness,
      text: [byline.jobTitle, byline.organization].filter(Boolean).join(" at "),
    });
  }
  if (byline.yearsExperience) {
    facts.push({ icon: Award, text: `${byline.yearsExperience}+ years of teaching / subject experience` });
  }
  if (byline.location) facts.push({ icon: MapPin, text: byline.location });

  return (
    <section
      aria-labelledby="about-author"
      className="mt-12 rounded-3xl border border-border bg-surface p-6 sm:p-8"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-ink">About the author</p>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
        <AuthorAvatar byline={byline} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id="about-author" className="text-xl font-semibold tracking-tight text-ink">
            {byline.path ? (
              <Link href={byline.path} className="hover:underline">
                {byline.name}
              </Link>
            ) : (
              byline.name
            )}
          </h2>
          {byline.headline ? (
            <p className="mt-1 text-sm font-medium text-muted">{byline.headline}</p>
          ) : null}

          {facts.length ? (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm text-ink/80">
              {facts.map((f) => (
                <li key={f.text} className="flex items-center gap-2">
                  <f.icon className="h-4 w-4 shrink-0 text-muted-2" aria-hidden />
                  {f.text}
                </li>
              ))}
            </ul>
          ) : null}

          {byline.bio ? (
            <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/80">
              {byline.bio}
            </p>
          ) : null}

          {byline.credentials.length ? (
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-2">Qualifications</h3>
              <ul className="mt-2 flex flex-col gap-1 text-sm text-ink/80">
                {byline.credentials.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-ink" aria-hidden />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {byline.expertise.length ? (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {byline.expertise.map((e) => (
                <span key={e} className="rounded-full border border-border bg-white px-3 py-1 text-xs font-medium text-ink/80">
                  {e}
                </span>
              ))}
            </div>
          ) : null}

          {byline.links.length || byline.path ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {byline.path ? (
                <Link href={byline.path} className="font-semibold text-ink underline-offset-4 hover:underline">
                  {postCount && postCount > 1 ? `All ${postCount} articles by ${byline.name.split(" ")[0]}` : "View profile"}
                </Link>
              ) : null}
              {byline.links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer me"
                 
                  className="inline-flex items-center gap-1 text-muted hover:text-ink"
                >
                  {l.label}
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
