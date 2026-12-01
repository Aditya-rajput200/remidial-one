# First-party visitor analytics (2026-12-01)

How the public marketing site records visits, and where they're reported.

## Flow

```
app/(marketing)/layout.tsx
  └─ components/analytics/VisitorTracker.tsx      (client; marketing pages only)
       lib/analytics/visitors/client.ts            visitor hash, 30-min sessions, sendBeacon
          │  POST /api/analytics/collect  {e:[pv|end|vit, …]}  (text/plain JSON)
          ▼
app/api/analytics/collect/route.ts                 DNT/GPC, same-origin, bot UA, rate limit → 204
  └─ after(): lib/analytics/visitors/collect.ts    Visitor / VisitorSession / PageView writes
                                                   + 1-in-500 purge of rows > 395 days old
lib/analytics/visitors/queries.ts                  IST-bucketed reports (raw SQL)
  ├─ GET /api/admin/analytics/overview?days=7|30|90   → admin Overview panel
  └─ GET /api/admin/analytics/report?days=7|30|90     → /admin/analytics
```

Both admin APIs and both UIs require the `analytics.read` permission (SUPER_ADMIN, ADMIN and CONTENT_MANAGER by default).

## Events

| `t` | When | Fields |
|---|---|---|
| `pv` | each route change | `v` visitor hash, `s` session id, `p` pageview id, `path`; `ref` (referrer host, hard load only) and `utm` only on a session's first pageview; `touch` |
| `end` | leaving a route, tab hidden, pagehide | `dur` visible ms, `scroll` max % (server keeps the maximum) |
| `vit` | Web Vitals from `useReportWebVitals` | LCP / INP / CLS / FCP / TTFB, attached to the hard-loaded pageview |

A new session starts after 30 minutes without a pageview, or when a visitor arrives through a different UTM campaign. Bounce = one pageview and under 10 seconds.

## Privacy (DPDP-style minimisation)

- The visitor id is SHA-256 of browser configuration + a random seed, generated in the browser and kept in localStorage + a first-party `r1_vid` cookie (395 days). Raw configuration values are never sent. There is no canvas/WebGL fingerprinting, and clearing site data makes a new visitor (no re-identification).
- No IP address, no query strings (paths are normalised), no user/account linkage. Location is coarse CDN header geo (Vercel `x-vercel-ip-*`, or Cloudflare `cf-ipcountry`).
- Do-Not-Track, Global Privacy Control, `navigator.webdriver`, and the opt-out button on `/privacy-policy` (`r1_analytics_optout` in localStorage) all disable tracking. The server drops requests with a `DNT: 1` or `Sec-GPC: 1` header too.
- `/admin`, `/api`, `/student`, `/mentor`, `/parent`, `/session`, `/payments` are never recorded, even if a beacon claims them.
- Raw rows are purged after 395 days.

## Local development

Local dev uses the live Neon database, so `/api/analytics/collect` records nothing unless `NODE_ENV=production` or `ANALYTICS_IN_DEV=1` is set. Set the flag in `.env.local` only while working on this feature.

## Scaling notes

- The rate limiter is in-memory (`lib/security/rate-limit.ts`), per instance: 120 events/min per IP, 60/min per visitor hash.
- Reports read raw tables through `(startedAt)`, `(path, createdAt)` and similar indexes. That's fine for 90-day ranges at current traffic. If ranges start scanning millions of rows, add a daily rollup table filled by the existing Vercel cron.
