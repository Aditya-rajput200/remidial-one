"use client";

import { useState } from "react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { GraduationCap, Users, CalendarClock, XCircle, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { SkeletonStatCards } from "@/components/dashboard/DashboardSkeletons";
import { VisitorOverviewPanel } from "@/components/admin/analytics/VisitorOverviewPanel";
import type { RangeDays } from "@/lib/analytics/visitors/dates";

type DashboardStats = {
  totalStudents: number;
  totalMentors: number;
  activeMentors: number;
  upcomingBookings: number;
  totalBookings: number;
  cancelledBookings: number;
  recentSignups: number;
};

export default function AdminDashboardPage() {
  const { data: stats } = useApi<DashboardStats>("/api/admin/dashboard");
  const perms = usePermissions();
  const [visitorDays, setVisitorDays] = useState<RangeDays>(30);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Admin Overview"
        description="A snapshot of what's happening across the platform right now."
      />

      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Users} value={stats.totalStudents} label="Total students" />
          <StatCard icon={GraduationCap} value={stats.totalMentors} label="Total mentors" hint={`${stats.activeMentors} active`} />
          <StatCard icon={UserPlus} value={stats.recentSignups} label="New signups (7d)" />
          <StatCard icon={CalendarClock} value={stats.upcomingBookings} label="Upcoming sessions (7d)" />
          <StatCard icon={CalendarClock} value={stats.totalBookings} label="Total bookings" />
          <StatCard icon={XCircle} value={stats.cancelledBookings} label="Cancelled bookings" />
        </div>
      ) : (
        <SkeletonStatCards count={6} />
      )}

      {/* Website visitors — only for staff with analytics.read (the API enforces it too). */}
      {perms.can("analytics.read") ? (
        <VisitorOverviewPanel days={visitorDays} onDaysChange={setVisitorDays} showReportLink />
      ) : null}
    </div>
  );
}
