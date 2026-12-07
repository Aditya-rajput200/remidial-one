import "server-only";
import type { z } from "zod";
import type { campaignSchema } from "@/lib/communication/validation";
import { resolveScheduledAt, ScheduleError } from "@/lib/communication/schedule";
import { CommunicationError } from "@/lib/communication/errors";
import { sanitizeEmailHtml } from "@/lib/communication/emailLayout";
import type { Prisma } from "@/lib/generated/prisma/client";

type Input = z.infer<typeof campaignSchema>;

/** Campaign form → Prisma data (status untouched). Validates the schedule when SCHEDULED. */
export function campaignData(input: Input, opts: { requireFutureSchedule: boolean }) {
  let scheduledAt: Date | null = null;
  const timezone = input.schedule?.timezone || "Asia/Kolkata";
  if (input.sendMode === "SCHEDULED") {
    if (!input.schedule) throw new CommunicationError("Pick a date and time for the scheduled send.");
    try {
      scheduledAt = resolveScheduledAt(input.schedule.date, input.schedule.time, timezone, new Date(), opts.requireFutureSchedule ? 60_000 : -Infinity);
    } catch (e) {
      if (e instanceof ScheduleError) throw new CommunicationError(e.message);
      throw e;
    }
  }
  return {
    name: input.name,
    description: input.description?.trim() || null,
    audience: input.audience,
    audienceConfig: input.audienceConfig as Prisma.InputJsonValue,
    templateId: input.templateId || null,
    content: { ...input.content, bodyHtml: sanitizeEmailHtml(input.content.bodyHtml) } as Prisma.InputJsonValue,
    purpose: input.purpose,
    fromName: input.fromName,
    fromEmail: input.fromEmail.toLowerCase(),
    replyTo: input.replyTo || null,
    sendMode: input.sendMode,
    scheduledAt,
    timezone,
  };
}
