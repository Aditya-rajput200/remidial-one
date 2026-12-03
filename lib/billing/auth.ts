import "server-only";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import type { PermissionKey } from "@/lib/auth/permissions";
import type { User } from "@/lib/generated/prisma/client";

/** Throws unless the user holds at least one of the permissions. */
export async function requireAnyPermission(...keys: PermissionKey[]): Promise<User> {
  const user = await requireUser();
  for (const k of keys) if (await userHasPermission(user, k)) return user;
  throw new ForbiddenError(`Missing permission: ${keys.join(" or ")}`);
}
