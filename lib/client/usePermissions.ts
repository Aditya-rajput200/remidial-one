"use client";

import { useApi } from "@/lib/client/apiCache";

/**
 * The signed-in staff user's permission keys (GET /api/admin/me/permissions).
 * For showing/hiding UI only — the server is the authority.
 */
export function usePermissions() {
  const { data } = useApi<{ role: string; permissions: string[] }>("/api/admin/me/permissions", { dedupeMs: 60_000 });
  const set = new Set(data?.permissions ?? []);
  return {
    loaded: Boolean(data),
    role: data?.role,
    can: (key: string) => set.has(key),
  };
}
