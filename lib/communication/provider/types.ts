/**
 * Provider-neutral email delivery contract. Campaign/automation logic only
 * talks to this; swapping Resend for SES/SMTP means a new adapter, nothing
 * else.
 */
export type OutboundEmail = {
  from: string; // "Name <email>"
  to: string;
  subject: string;
  html: string;
  replyTo?: string | null;
  headers?: Record<string, string>;
  /** Provider-side dedupe for retries of the same logical message. */
  idempotencyKey: string;
  tags?: Record<string, string>;
};

export type SendOutcome =
  /** The provider accepted the message and returned its id. */
  | { ok: true; providerMessageId: string }
  | { ok: false; transient: boolean; error: string; statusCode?: number | null };

export interface EmailProvider {
  readonly name: string;
  isConfigured(): boolean;
  send(email: OutboundEmail): Promise<SendOutcome>;
}
