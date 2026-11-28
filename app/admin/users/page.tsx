"use client";

import { useCallback, useState } from "react";
import { invalidateApi, useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { UsersRound, Search, UserPlus } from "lucide-react";
import { useSession } from "@/lib/auth/SessionProvider";
import { StaffAccountDialog, type PendingStaff } from "./StaffAccountDialog";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
};

// Staff only — students and mentors are managed from their own admin pages.
// Keep in sync with STAFF_ROLES in lib/validation/users.ts.
const ROLE_OPTIONS = ["SUPER_ADMIN", "ADMIN", "COUNSELOR"];

const STATUS_TONE: Record<string, "lime" | "ink" | "outline"> = {
  ACTIVE: "lime",
  PENDING_VERIFICATION: "outline",
  SUSPENDED: "ink",
  DISABLED: "ink",
};

function roleLabel(role: string) {
  if (role === "COUNSELOR") return "Counsellor";
  return role
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const debouncedQ = useDebouncedValue(q);

  const params = new URLSearchParams({ limit: "50" });
  if (debouncedQ) params.set("q", debouncedQ);
  if (role) params.set("role", role);
  const { data, error } = useApi<{ users: UserRow[] }>(`/api/admin/users?${params.toString()}`, {
    keepPreviousData: true,
  });
  const users = data?.users ?? null;
  const { session } = useSession();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, setPending] = useState<PendingStaff | null>(null);
  const closeDialog = useCallback(() => setDialogOpen(false), []);
  const refreshList = useCallback(() => invalidateApi("/api/admin/users"), []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Users & Roles"
        description="Staff accounts — Super Admins, Admins and Counsellors. Add a staff member with email OTP verification, or change a role and permissions from their detail page."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={role} onChange={(e) => setRole(e.target.value)} className="max-w-xs">
          <option value="">All roles</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setPending(null);
            setDialogOpen(true);
          }}
        >
          <UserPlus className="h-4 w-4" />
          Add staff member
        </Button>
      </div>

      <StaffAccountDialog
        open={dialogOpen}
        pending={pending}
        canCreateAdmins={session?.role === "super_admin"}
        onClose={closeDialog}
        onChanged={refreshList}
      />

      {error ? <p className="text-sm font-medium text-error">{error}</p> : null}

      {users === null && !error ? (
        <SkeletonTable rows={6} cols={4} />
      ) : users && users.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{user.name}</div>
                    <div className="text-xs text-muted">{user.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="outline">{roleLabel(user.role)}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[user.status] ?? "outline"}>{user.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-muted">{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {user.status === "PENDING_VERIFICATION" ? (
                        <Button
                          size="sm"
                          variant="primary-lime"
                          onClick={() => {
                            setPending({ id: user.id, name: user.name, email: user.email, role: user.role });
                            setDialogOpen(true);
                          }}
                        >
                          Verify OTP
                        </Button>
                      ) : null}
                      <Button href={`/admin/users/${user.id}`} size="sm" variant="secondary-outline">
                        Manage
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={q || role ? Search : UsersRound}
          title="No staff found"
          description={q || role ? "Try a different search or filter." : "Add your first staff member to get started."}
        />
      )}
    </div>
  );
}
