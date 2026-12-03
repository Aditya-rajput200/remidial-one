import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay integration, over plain HTTP.
 *
 * No SDK: the surface we need is three REST calls plus one HMAC check, and
 * `fetch` + `node:crypto` cover all of it — so this adds no dependency to the
 * app. The shapes below are the fields we actually read; Razorpay's responses
 * carry more and are stored verbatim on Payment.rawPayload for disputes.
 *
 * We use **Payment Links**, not an embedded checkout. The parent pays on a
 * Razorpay-hosted page, so card details never touch our forms, our servers or
 * our database — which is what keeps the brief's "do not store sensitive
 * payment credentials" true by construction rather than by discipline.
 *
 * Money is always an integer count of minor units (paise for INR), matching
 * both our columns and Razorpay's API. No floats anywhere in this file.
 */

const API_BASE = "https://api.razorpay.com/v1";

export { RazorpayApiError, RazorpayNotConfiguredError } from "@/lib/payments/razorpay-errors";
import { RazorpayApiError, RazorpayNotConfiguredError } from "@/lib/payments/razorpay-errors";

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
}

/**
 * True when the configured key is a test key. Surfaced in the UI so nobody
 * mistakes a sandbox payment for real money — `rzp_test_…` vs `rzp_live_…` is
 * Razorpay's own convention.
 */
export function isRazorpayTestMode(): boolean {
  return (process.env.RAZORPAY_KEY_ID ?? "").startsWith("rzp_test");
}

function authHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new RazorpayNotConfiguredError();
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/json",
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      // Never let a hung provider hold a request open indefinitely.
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new RazorpayApiError(
      error instanceof Error && error.name === "TimeoutError"
        ? "Razorpay didn't respond in time. No payment request was created."
        : "Couldn't reach Razorpay. No payment request was created.",
    );
  }

  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new RazorpayApiError(`Razorpay returned a non-JSON response (${response.status}).`, response.status);
  }

  if (!response.ok) {
    const described = (parsed as { error?: { description?: string } })?.error?.description;
    throw new RazorpayApiError(described || `Razorpay rejected the request (${response.status}).`, response.status);
  }

  return parsed as T;
}

// ---------------------------------------------------------------------------
// Payment links
// ---------------------------------------------------------------------------

export type RazorpayPaymentLink = {
  id: string;
  short_url: string;
  status: string;
  amount: number;
  currency: string;
  reference_id?: string;
};

export async function createPaymentLink(input: {
  amountMinor: number;
  currency: string;
  description: string;
  /** Our Payment row id — Razorpay requires it to be unique per link. */
  referenceId: string;
  customer: { name: string; email: string; contact?: string };
  /** Where Razorpay sends the payer after paying. */
  callbackUrl: string;
  expireAt: Date;
  notes?: Record<string, string>;
}): Promise<RazorpayPaymentLink> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new RazorpayApiError("A payment amount must be a positive whole number of paise.");
  }

  return call<RazorpayPaymentLink>("/payment_links", {
    method: "POST",
    body: {
      amount: input.amountMinor,
      currency: input.currency,
      description: input.description.slice(0, 2048),
      reference_id: input.referenceId,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        ...(input.customer.contact ? { contact: input.customer.contact } : {}),
      },
      // Razorpay emails/SMSes the payer as well as us — belt and braces for a
      // link the parent has to act on.
      notify: { email: true, sms: Boolean(input.customer.contact) },
      reminder_enable: true,
      callback_url: input.callbackUrl,
      callback_method: "get",
      // Razorpay wants whole seconds, and rejects anything under 15 minutes out.
      expire_by: Math.floor(input.expireAt.getTime() / 1000),
      notes: input.notes,
    },
  });
}

export async function cancelPaymentLink(linkId: string): Promise<void> {
  await call(`/payment_links/${encodeURIComponent(linkId)}/cancel`, { method: "POST" });
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export type RazorpayPayment = {
  id: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  amount: number;
  currency: string;
  order_id?: string;
  error_description?: string;
  method?: string;
  amount_refunded?: number;
  created_at?: number;
};

/**
 * Reads a payment straight from Razorpay. Used to confirm a webhook's claim
 * against the provider's own record before money is treated as received —
 * a webhook body is attacker-shaped input until both its signature and the
 * provider agree.
 */
export async function fetchPayment(paymentId: string): Promise<RazorpayPayment> {
  return call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

// ---------------------------------------------------------------------------
// Webhook verification
// ---------------------------------------------------------------------------

/**
 * Verifies `X-Razorpay-Signature` against the raw request body.
 *
 * The body must be the exact bytes Razorpay sent — re-serialising parsed JSON
 * changes key order and whitespace and will never match. Comparison is
 * timing-safe, and a length mismatch returns false before comparing rather
 * than letting timingSafeEqual throw.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;

  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const given = signature.trim();
  if (given.length !== expected.length) return false;

  try {
    return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(given, "utf8"));
  } catch {
    return false;
  }
}

/**
 * Verifies the signature Razorpay appends to a Payment Link's callback URL:
 * HMAC-SHA256 over `link_id|reference_id|link_status|payment_id`, keyed with
 * the API key secret. A valid signature proves the redirect came from
 * Razorpay; callers still confirm the payment with fetchPayment() before
 * treating it as money received.
 */
export function verifyPaymentLinkCallbackSignature(params: {
  paymentLinkId: string;
  referenceId: string;
  status: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !params.signature) return false;
  const expected = createHmac("sha256", secret)
    .update(`${params.paymentLinkId}|${params.referenceId}|${params.status}|${params.paymentId}`, "utf8")
    .digest("hex");
  const given = params.signature.trim();
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(given, "utf8"));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Orders + Standard Checkout (parent self-serve, 2026-12-03)
// ---------------------------------------------------------------------------

export type RazorpayOrder = {
  id: string;
  amount: number;
  amount_paid: number;
  currency: string;
  receipt?: string;
  status: "created" | "attempted" | "paid";
};

/**
 * Creates an order for Standard Checkout. The amount comes from our database,
 * never from the browser; the order id is what checkout.js is opened with and
 * what the payment signature is computed over.
 */
export async function createOrder(input: {
  amountMinor: number;
  currency: string;
  /** Our Payment id — max 40 chars, shown in the Razorpay dashboard. */
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 100) {
    throw new RazorpayApiError("An order must be at least ₹1, in whole paise.");
  }
  return call<RazorpayOrder>("/orders", {
    method: "POST",
    body: {
      amount: input.amountMinor,
      currency: input.currency,
      receipt: input.receipt.slice(0, 40),
      notes: input.notes,
    },
  });
}

export async function fetchOrder(orderId: string): Promise<RazorpayOrder> {
  return call<RazorpayOrder>(`/orders/${encodeURIComponent(orderId)}`);
}

/** All payment attempts on an order — used by status reconciliation. */
export async function fetchOrderPayments(orderId: string): Promise<RazorpayPayment[]> {
  const res = await call<{ items: RazorpayPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`);
  return res.items ?? [];
}

/**
 * Captures an authorised payment. Accounts normally auto-capture; this covers
 * the ones that don't, so an authorised payment never sits unconfirmed (and
 * is never treated as paid until Razorpay says "captured").
 */
export async function capturePayment(paymentId: string, amountMinor: number, currency: string): Promise<RazorpayPayment> {
  return call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: "POST",
    body: { amount: amountMinor, currency },
  });
}

export type RazorpayRefund = {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: "pending" | "processed" | "failed";
};

export async function createRefund(input: {
  paymentId: string;
  amountMinor: number;
  /** Our PaymentRefund id — Razorpay echoes it back. */
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayRefund> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new RazorpayApiError("A refund must be a positive whole number of paise.");
  }
  return call<RazorpayRefund>(`/payments/${encodeURIComponent(input.paymentId)}/refund`, {
    method: "POST",
    body: { amount: input.amountMinor, speed: "normal", receipt: input.receipt.slice(0, 40), notes: input.notes },
  });
}

/**
 * Verifies the signature checkout.js hands back after a payment:
 * HMAC-SHA256(order_id + "|" + payment_id) keyed with the API key secret.
 * Proves the success callback came from Razorpay for *this* order; the caller
 * still re-fetches the payment before treating it as money received.
 */
export function verifyCheckoutSignature(params: { orderId: string; paymentId: string; signature: string }): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !params.signature || !params.orderId || !params.paymentId) return false;
  const expected = createHmac("sha256", secret).update(`${params.orderId}|${params.paymentId}`, "utf8").digest("hex");
  const given = params.signature.trim();
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(given, "utf8"));
  } catch {
    return false;
  }
}

/** The public key id for checkout.js. Safe to send to the browser; the secret never is. */
export function publicKeyId(): string {
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!keyId) throw new RazorpayNotConfiguredError();
  return keyId;
}

/** Minor units -> a display string, e.g. 150000 -> "₹1,500.00". */
export function formatMinor(amountMinor: number, currency = "INR"): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
}
