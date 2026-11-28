import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

type AuditLogInput = {
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
};

/**
 * Records an immutable audit trail entry. Never pass passwords, tokens,
 * secrets, or full payment card details in `metadata`.
 */
export function recordAuditLog(input: AuditLogInput) {
  return prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
      ip: input.ip,
    },
  });
}

/**
 * Several entries in one INSERT — for actions that touch many rows at once,
 * like scheduling a two-month timetable, where one entry per class keeps each
 * class individually traceable without 60 round trips.
 */
export function recordAuditLogs(inputs: AuditLogInput[]) {
  if (inputs.length === 0) return Promise.resolve({ count: 0 });
  return prisma.auditLog.createMany({
    data: inputs.map((input) => ({
      actorId: input.actorId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
      ip: input.ip,
    })),
  });
}
