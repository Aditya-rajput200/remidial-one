"use client";

import { useCallback, useState } from "react";
import { fetchJson } from "@/lib/client/apiCache";

/**
 * Opens Razorpay Standard Checkout for a plan.
 *
 * The browser only ever sends ids. The server prices the plan, creates the
 * order and returns the public key id; the result handler posts Razorpay's
 * signed response back to /api/payments/verify. Nothing here decides that a
 * payment succeeded — the server does, after checking with Razorpay. If the
 * tab closes mid-payment the webhook still activates the package.
 *
 * UPI (intent / collect) and, on desktop, a transaction-specific UPI QR are
 * shown by Checkout itself when UPI is enabled on the Razorpay account.
 */

type Order = {
  paymentId: string;
  orderId: string;
  keyId: string;
  amountMinor: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name?: string; email?: string; contact?: string };
  testMode: boolean;
};

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading = null;
        reject(new Error("Couldn't load the secure payment window. Check your connection and try again."));
      };
      document.body.appendChild(s);
    });
  }
  return loading;
}

export type CheckoutOutcome =
  | { kind: "paid"; paymentId: string; invoiceId: string | null }
  | { kind: "pending"; paymentId: string }
  | { kind: "dismissed" }
  | { kind: "failed"; message: string };

export function useRazorpayCheckout() {
  const [busy, setBusy] = useState(false);

  const start = useCallback(
    async (input: { studentId: string; planId: string; promoCode?: string | null; renewalOfId?: string | null }): Promise<CheckoutOutcome> => {
      setBusy(true);
      try {
        const [order] = await Promise.all([
          fetchJson<Order>("/api/payments/create-order", { method: "POST", body: JSON.stringify(input) }),
          loadScript(),
        ]);
        if (!window.Razorpay) throw new Error("The payment window didn't load.");

        return await new Promise<CheckoutOutcome>((resolve) => {
          let settled = false;
          const done = (o: CheckoutOutcome) => {
            if (settled) return;
            settled = true;
            resolve(o);
          };
          const rzp = new window.Razorpay!({
            key: order.keyId,
            order_id: order.orderId,
            amount: order.amountMinor,
            currency: order.currency,
            name: order.name,
            description: order.description,
            prefill: order.prefill,
            notes: { paymentId: order.paymentId },
            theme: { color: "#2fb201" },
            retry: { enabled: true },
            handler: async (r: RazorpayResponse) => {
              try {
                const v = await fetchJson<{ status: "PAID" | "PENDING"; paymentId: string; invoiceId: string | null }>("/api/payments/verify", {
                  method: "POST",
                  body: JSON.stringify(r),
                });
                done(v.status === "PAID" ? { kind: "paid", paymentId: v.paymentId, invoiceId: v.invoiceId } : { kind: "pending", paymentId: v.paymentId });
              } catch {
                // The money may still have gone through — the webhook will confirm it.
                done({ kind: "pending", paymentId: order.paymentId });
              }
            },
            modal: { ondismiss: () => done({ kind: "dismissed" }), confirm_close: true },
          });
          rzp.on("payment.failed", (e) => {
            // Checkout lets the parent retry inside the same window; only
            // report if they then close it.
            void e;
          });
          rzp.open();
        });
      } catch (error) {
        return { kind: "failed", message: error instanceof Error ? error.message : "Payment could not be started." };
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { start, busy };
}
