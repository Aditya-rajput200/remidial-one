// Kept out of the "server-only" razorpay.ts so lib/api/respond.ts can map them.

export class RazorpayNotConfiguredError extends Error {
  readonly status = 503;
  constructor() {
    super(
      "Payments aren't configured yet. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET.",
    );
  }
}

export class RazorpayApiError extends Error {
  readonly status = 502;
  constructor(
    message: string,
    readonly providerStatus?: number,
  ) {
    super(message);
  }
}
