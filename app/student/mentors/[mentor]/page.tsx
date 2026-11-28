"use client";

import { useEffect, useState, use } from "react";
import { notFound } from "next/navigation";
import { UserRound, MessageSquare } from "lucide-react";
import { useStudentData } from "@/lib/data/useStudentData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SessionCard } from "@/components/dashboard/SessionCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonDetailHeader, SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

type MentorDetail = {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  qualifications: string;
  teachingStyle: string;
  subjects: { slug: string; name: string }[];
  grades: { slug: string; name: string }[];
  yearsExperience: number | null;
};

export default function StudentMentorDetailPage(props: PageProps<"/student/mentors/[mentor]">) {
  const { mentor: mentorId } = use(props.params);
  const { data } = useStudentData();
  const [mentor, setMentor] = useState<MentorDetail | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/mentors/${mentorId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled) setMentor(body?.mentor ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [mentorId]);

  if (mentor === null) notFound();
  if (!data || mentor === undefined) {
    return (
      <div className="flex flex-col gap-8">
        <div className="mb-6 flex flex-col gap-2 sm:mb-8">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-40" />
        </div>
        <SkeletonDetailHeader />
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Class history</h2>
          <SkeletonSessionList count={2} />
        </div>
      </div>
    );
  }

  const history = data.sessions.filter((s) => s.counterpartId === mentorId);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={mentor.name}
        description={mentor.subjects.map((s) => s.name).join(", ") || "Mentor"}
        action={
          <Button href="/student/messages" variant="primary-lime" size="sm" className="gap-1.5">
            <MessageSquare className="h-4 w-4" aria-hidden />
            Message
          </Button>
        }
      />

      <div className="flex items-start gap-4 rounded-2xl border border-border bg-white p-6">
        <Avatar src={mentor.avatarUrl} alt={mentor.name} size="lg" />
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {mentor.grades.map((g) => (
              <Badge key={g.slug} tone="outline">
                {g.name}
              </Badge>
            ))}
          </div>
          {mentor.bio ? <p className="text-sm leading-relaxed text-muted">{mentor.bio}</p> : null}
          {mentor.qualifications ? (
            <p className="text-xs text-muted-2">{mentor.qualifications}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink">Class history</h2>
        {history.length > 0 ? (
          <div className="flex flex-col gap-4">
            {history.map((s) => (
              <SessionCard key={s.id} session={s} viewer="student" timezone={data.timezone} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={UserRound}
            title="No classes yet"
            description="Classes with this teacher will appear here once your advisor schedules them."
          />
        )}
      </div>
    </div>
  );
}
