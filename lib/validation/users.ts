import { z } from "zod";

export const ALL_ROLES = [
  "STUDENT",
  "MENTOR",
  "PARENT",
  "ADMIN",
  "SUPER_ADMIN",
  "CONTENT_MANAGER",
  "SUPPORT_AGENT",
  "FINANCE_MANAGER",
  "MODERATOR",
  "COUNSELOR",
] as const;

// The only roles the admin "Users & Roles" section lists, creates, or assigns.
// Students and mentors are managed from their own admin pages and onboarding
// pipelines, never from here.
export const STAFF_ROLES = ["SUPER_ADMIN", "ADMIN", "COUNSELOR"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(role: string): role is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(role);
}

export const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.email().max(255),
  role: z.enum(STAFF_ROLES),
  title: z.string().trim().max(120).optional(),
});

export const verifyStaffOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

// Permission keys are validated against ALL_PERMISSION_KEYS (lib/auth/permissions.ts)
// in the route handler, not here — that catalog can grow without this file
// needing to track it.
export const updateUserAccessSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("change_role"), role: z.enum(STAFF_ROLES) }),
  z.object({
    action: z.literal("grant_permission"),
    permissionKey: z.string().min(1),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("revoke_permission"),
    permissionKey: z.string().min(1),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({ action: z.literal("remove_override"), permissionKey: z.string().min(1) }),
]);
