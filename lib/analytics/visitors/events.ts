// Wire format for POST /api/analytics/collect. Field names are short because
// every pageview sends one of these over navigator.sendBeacon.
import { z } from "zod";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const clientId = z.string().regex(/^[A-Za-z0-9_-]{8,40}$/);
const utmValue = z.string().trim().min(1).max(100).optional();

export const pageviewEvent = z.object({
  t: z.literal("pv"),
  /** Visitor hash (SHA-256 hex). */
  v: hash,
  /** Session client id. */
  s: clientId,
  /** Pageview client id. */
  p: clientId,
  path: z.string().min(1).max(500),
  /** External referrer hostname — sent only on the first pageview of a session. */
  ref: z.string().trim().max(255).optional(),
  utm: z
    .object({ source: utmValue, medium: utmValue, campaign: utmValue, term: utmValue, content: utmValue })
    .optional(),
  /** Touch-capable device (lets the server tell iPadOS from macOS). */
  touch: z.boolean().optional(),
});

export const pageEndEvent = z.object({
  t: z.literal("end"),
  s: clientId,
  p: clientId,
  /** Visible time on the page so far (ms), capped at 6 hours. */
  dur: z.number().int().min(0).max(6 * 60 * 60 * 1000),
  /** Deepest scroll reached, 0–100. */
  scroll: z.number().int().min(0).max(100),
});

export const vitalEvent = z.object({
  t: z.literal("vit"),
  s: clientId,
  p: clientId,
  name: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]),
  value: z.number().min(0).max(120_000),
});

export const collectEvent = z.discriminatedUnion("t", [pageviewEvent, pageEndEvent, vitalEvent]);
export const collectPayload = z.object({ e: z.array(collectEvent).min(1).max(10) });

export type PageviewEvent = z.infer<typeof pageviewEvent>;
export type PageEndEvent = z.infer<typeof pageEndEvent>;
export type VitalEvent = z.infer<typeof vitalEvent>;
export type CollectEvent = z.infer<typeof collectEvent>;
