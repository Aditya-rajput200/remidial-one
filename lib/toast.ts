"use client";

import { toast } from "sonner";

/**
 * Single import point for user feedback toasts across the site and dashboards.
 *
 * Conventions:
 * - Outcome of an action the user just took (saved, sent, deleted, failed)
 *   → `toast.success` / `toastError`.
 * - Field-level validation and "couldn't load this page" states stay inline —
 *   they describe something on screen and must persist, not vanish.
 * - Destructive or irreversible actions → `await confirmToast(...)` (replaces
 *   the browser's native `window.confirm`).
 */
export { toast };

/** Shows an error toast from a caught value, falling back to `fallback`. */
export function toastError(error: unknown, fallback = "Something went wrong. Please try again.") {
  const message =
    error instanceof Error && error.message
      ? error.message
      : typeof error === "string" && error
        ? error
        : fallback;
  return toast.error(message);
}

/** Reads `{ error }` from a failed JSON response (if any) and toasts it. */
export async function toastResponseError(res: Response, fallback = "Request failed. Please try again.") {
  const body = await res
    .clone()
    .json()
    .catch(() => null);
  const message = (body as { error?: unknown } | null)?.error;
  return toast.error(typeof message === "string" && message ? message : fallback);
}

/**
 * `fetch` for mutations: on a network failure or non-2xx response it toasts the
 * API's `{ error }` (or `error` fallback) and returns null; on success it toasts
 * `success` (when given) and returns the Response for further reading.
 */
export async function fetchWithToast(
  url: string,
  init: RequestInit,
  messages: { error: string; success?: string },
): Promise<Response | null> {
  const res = await fetch(url, init).catch(() => null);
  if (!res) {
    toast.error(messages.error);
    return null;
  }
  if (!res.ok) {
    await toastResponseError(res, messages.error);
    return null;
  }
  if (messages.success) toast.success(messages.success);
  return res;
}

type ConfirmOptions = {
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive (red). */
  destructive?: boolean;
};

/**
 * Toast-based replacement for `window.confirm`. Resolves `true` only when the
 * confirm button is pressed; cancel, close, swipe-away or Escape resolve
 * `false`. Stays open until the user answers.
 */
export function confirmToast(message: string, options: ConfirmOptions = {}): Promise<boolean> {
  const { description, confirmLabel = "Confirm", cancelLabel = "Cancel", destructive = false } = options;

  return new Promise((resolve) => {
    let settled = false;
    const settle = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    toast.warning(message, {
      description,
      duration: Infinity,
      // Inline style, not a class: per-toast classNames are concatenated with
      // the Toaster's (no merge), so a second bg-* class would race bg-ink.
      actionButtonStyle: destructive ? { background: "var(--color-error)" } : undefined,
      action: { label: confirmLabel, onClick: () => settle(true) },
      cancel: { label: cancelLabel, onClick: () => settle(false) },
      onDismiss: () => settle(false),
      onAutoClose: () => settle(false),
    });
  });
}
