import "server-only";
import { prisma } from "@/lib/db/prisma";
import { sendEmail } from "@/lib/email/send";

/**
 * sendEmail plus a delivery record, for emails a counsellor may need to
 * retry (demo confirmations). Never throws: the action that triggered the
 * email (e.g. the demo booking) is already saved, and a failed send leaves a
 * FAILED row the UI offers to retry.
 */
export async function deliverLoggedEmail(input: {
  template: string;
  to: string;
  subject: string;
  html: string;
  entityType: string;
  entityId: string;
}): Promise<{ ok: boolean; logId: string | null }> {
  const result = await sendEmail({ to: input.to, subject: input.subject, html: input.html });
  try {
    const log = await prisma.emailDeliveryLog.create({
      data: {
        template: input.template,
        toEmail: input.to,
        subject: input.subject,
        html: input.html,
        entityType: input.entityType,
        entityId: input.entityId,
        status: result.ok ? "SENT" : "FAILED",
        lastError: result.ok ? null : result.reason,
      },
      select: { id: true },
    });
    return { ok: result.ok, logId: log.id };
  } catch (error) {
    console.error("[email] failed to record delivery", error);
    return { ok: result.ok, logId: null };
  }
}

/** Re-sends a logged email. Returns the new status. */
export async function retryLoggedEmail(logId: string): Promise<"SENT" | "FAILED" | "NOT_FOUND"> {
  const log = await prisma.emailDeliveryLog.findUnique({ where: { id: logId } });
  if (!log) return "NOT_FOUND";
  if (log.status === "SENT") return "SENT";
  const result = await sendEmail({ to: log.toEmail, subject: log.subject, html: log.html });
  await prisma.emailDeliveryLog.update({
    where: { id: logId },
    data: {
      status: result.ok ? "SENT" : "FAILED",
      attempts: { increment: 1 },
      lastError: result.ok ? null : result.reason,
    },
  });
  return result.ok ? "SENT" : "FAILED";
}
