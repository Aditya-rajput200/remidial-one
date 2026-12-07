import "server-only";
import type { Resend } from "resend";
import { getResendClient } from "@/lib/email/client";
import { isTransientError } from "@/lib/communication/schedule";
import type { EmailProvider, OutboundEmail, SendOutcome } from "@/lib/communication/provider/types";

type ResendLike = Pick<Resend, "emails">;

/**
 * Resend adapter. Only a returned message id counts as accepted — the queue
 * never marks a message SENT without one.
 */
export function createResendProvider(clientFactory: () => ResendLike | null = getResendClient): EmailProvider {
  return {
    name: "resend",
    isConfigured: () => clientFactory() !== null,
    async send(email: OutboundEmail): Promise<SendOutcome> {
      const client = clientFactory();
      if (!client) return { ok: false, transient: false, error: "Email provider not configured (RESEND_API_KEY is not set)." };
      try {
        const { data, error } = await client.emails.send(
          {
            from: email.from,
            to: email.to,
            subject: email.subject,
            html: email.html,
            replyTo: email.replyTo || undefined,
            headers: email.headers,
            tags: email.tags
              ? Object.entries(email.tags).map(([name, value]) => ({ name, value: value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256) }))
              : undefined,
          },
          { idempotencyKey: email.idempotencyKey.slice(0, 256) },
        );
        if (error) {
          return {
            ok: false,
            transient: isTransientError({ statusCode: error.statusCode, name: error.name, message: error.message }),
            error: `${error.name}: ${error.message}`.slice(0, 500),
            statusCode: error.statusCode,
          };
        }
        if (!data?.id) return { ok: false, transient: true, error: "Provider returned no message id." };
        return { ok: true, providerMessageId: data.id };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, transient: isTransientError({ message }), error: message.slice(0, 500) };
      }
    },
  };
}

let provider: EmailProvider | null = null;
export function getEmailProvider(): EmailProvider {
  provider ??= createResendProvider();
  return provider;
}
