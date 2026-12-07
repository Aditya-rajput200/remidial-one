import Link from "next/link";
import { ArrowUpRight, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";

export type PublicMentor = {
  id: string;
  name: string;
  bio: string | null;
  qualifications: string | null;
  yearsExperience: number | null;
  avatarUrl: string | null;
  subjects: { name: string }[];
  grades: { name: string }[];
};

export function MentorCard({ mentor }: { mentor: PublicMentor }) {
  return (
    <Link href={`/mentors/${mentor.id}`} className="group block h-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest">
      <Card interactive className="flex h-full flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          {mentor.avatarUrl ? (
            // The avatar URL is user supplied and stored in the account profile.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mentor.avatarUrl} alt="" className="h-16 w-16 rounded-full bg-surface object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface text-muted-2">
              <UserRound className="h-8 w-8" strokeWidth={1.5} aria-hidden />
            </div>
          )}
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted transition group-hover:bg-ink group-hover:text-white" aria-hidden>
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-5">
          <h2 className="text-xl font-semibold tracking-tight text-ink">{mentor.name}</h2>
          <p className="mt-1 text-sm text-muted">{mentor.qualifications || (mentor.yearsExperience ? `${mentor.yearsExperience} years of teaching experience` : "Verified mentor")}</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {mentor.subjects.slice(0, 3).map((subject) => <span key={subject.name} className="rounded-full bg-lime-50 px-3 py-1 text-xs font-medium text-forest">{subject.name}</span>)}
          {mentor.grades.slice(0, 2).map((grade) => <span key={grade.name} className="rounded-full border border-border px-3 py-1 text-xs text-muted">{grade.name}</span>)}
        </div>
        <p className="mt-4 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{mentor.bio || "Open this profile to learn about their subjects and teaching approach."}</p>
        <span className="mt-5 text-sm font-semibold text-ink">View mentor profile <span aria-hidden>→</span></span>
      </Card>
    </Link>
  );
}
