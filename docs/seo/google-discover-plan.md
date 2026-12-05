# Google Discover — setup & implementation plan

_Created 2026-12-05. Owner: SEO / content. Surface: `/blog/*` first, `/learn/*` second._

Discover is Google's feed on the Android Google app, the google.com mobile homepage and Chrome's new-tab page. There is no "submit to Discover": any indexed page that meets Google's content policies **can** appear. Eligibility is about four things, in this order of impact for us:

1. **A large, compelling image** (≥1200 px wide) plus permission to show it large (`max-image-preview:large`).
2. **Timely, people-first content** that matches interests users follow (board exams, results, admissions, study habits, parenting).
3. **Trust (E-E-A-T)**: clear author, dates, publisher, no clickbait titles.
4. **Technical basics**: indexed, fast on mobile, clean Article structured data.

## 1. Audit — where we stand today

| Area | Status | Notes |
|---|---|---|
| Indexability of `/blog`, `/learn` | ✅ | robots.ts allows; split sitemaps incl. `blog.xml`; IndexNow on publish |
| `max-image-preview:large` | ❌ → fixed in Phase 0 | Not set anywhere. Without it Discover shows a small thumbnail → far lower CTR |
| `og:image` on blog posts | ❌ → fixed in Phase 0 | `generateMetadata` in `app/(marketing)/blog/[slug]/page.tsx` never passed the cover, so every post shared the generic site card. Discover picks the og:image / schema image |
| Cover image size | ⚠️ | AI covers are 1536×1024 (OK). Manual uploads (`BlogCoverUploader`, writer studio) have no minimum-width check |
| BlogPosting JSON-LD | ⚠️ | Has headline, dates, author Person, reviewer, publisher. Missing: `image` as multiple ratios (16:9, 4:3, 1:1), `publisher.logo` |
| `/learn` Article JSON-LD | ⚠️ | No `image`, no og image per concept; author = Organization (fine) |
| `dateModified` | ⚠️ | Uses Prisma `updatedAt`, so any save (even a typo fix) looks like an update. Google flags artificial freshness |
| Author / E-E-A-T | ✅ | Writer profiles, author pages, Reviewed-by, EditorialNote |
| Title style | ⚠️ | AI pipeline optimises for search keywords; Discover rewards a human, curiosity-but-honest headline. No clickbait guard |
| RSS/Atom feed | ❌ | None. Lets Discover/Chrome "Follow" the site and helps fresh content get found |
| Web Stories | ❌ | Optional, later |
| Measurement | ❌ | Discover arrives as `google.com` / `googlequicksearchbox` referrer — indistinguishable from organic in our analytics. Search Console → Performance → Discover is the source of truth |
| Content mix | ⚠️ | Evergreen keyword posts. Discover mostly surfaces timely / interest-driven pieces |

## 2. Phases

### Phase 0 — Global setup (done in this change)

- `lib/seo.ts` `buildMetadata`: indexable pages now emit
  `robots: index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1` (also on `googleBot`).
- `app/layout.tsx` root metadata: same robots defaults for pages that don't call `buildMetadata`.
- `buildMetadata({ image })` accepts real `width`/`height` (was hard-coded 1200×630).
- Blog post `generateMetadata` passes the post's cover as `og:image` / `twitter:image`.

**Verify:** view-source of a live post → `<meta name="robots" content="index, follow, max-image-preview:large, …">` and `og:image` = cover URL. Then Search Console → URL Inspection → "Test live URL".

### Phase 1 — Images that qualify ✅ done 2026-12-05

1. **Minimum size gate.** `lib/blog/coverSize.ts` (`MIN_COVER_WIDTH = 1200`). The upload API (`lib/blog/upload.ts`) reads the real size with `sharp` and rejects covers (`purpose=cover`) under 1200 px; `BlogCoverUploader` checks before uploading and shows "Discover-ready · W×H" or a warning for the current cover. The AI-draft manual upload (`blogAiApi.uploadCover`) also sends `purpose=cover`. Inline images / profile photos are not size-gated. Tests: `lib/blog/__tests__/upload.test.ts`.
2. **No migration needed.** Instead of storing upload dimensions, every cover is served as fixed-size crops (below), so og:image width/height are always known.
3. **Multi-ratio images.** `app/og/blog/[slug]/[ratio]/route.tsx` serves 16:9 (1200×675), 4:3 (1200×900) and 1:1 (1200×1200) JPEGs, cropped with sharp's attention strategy; URLs from `lib/blog/coverImages.ts` carry `?v=<updatedAt>` to bust the CDN cache. Post pages use 16:9 as og/twitter image and all three as `BlogPosting.image`.
4. **Fallback branded card.** Posts with no cover (or a non-Blob external URL) get a branded title card at the same sizes.
5. **AI cover prompt** (`buildCoverPrompt`) now asks for candid, realistic photos of Indian students/parents, subject centred for cropping, no text/logos.

**Follow-up (editorial):** several existing covers have the post title baked into the image. Discover prefers images without text — regenerate those with the new prompt when convenient.

### Phase 2 — Structured data & freshness correctness ✅ done 2026-12-05

1. **Logo + audience.** `SITE_LOGO` (512×512 PNG) on the Organization (`@id` `#organization`), `BlogPosting.publisher` and `/learn` Article publisher; BlogPosting also gets `isAccessibleForFree` and parent/student `audience`.
2. **/learn images.** `app/og/learn/[subject]/[concept]/[ratio]` prerenders a branded card per concept in 16:9 / 4:3 / 1:1 (shared `lib/og/titleCard.tsx`, sizes in `lib/og/ratios.ts`); used as og:image and the Article `image` array.
3. **Honest `dateModified`.** New nullable `BlogPost.contentUpdatedAt` (migration `20261205120000_blog_content_updated_at`, additive + backfill). `lib/blog/contentUpdate.ts` stamps it on first publish and on material edits only (title wording change, or ≥5% of words added/removed); tag/cover/SEO-field edits and typo fixes don't count. All five write paths use it (admin create/PATCH, writer create/PATCH, AI approve). Drives the "Updated" label, `dateModified`, `article:modified_time` and sitemap `lastmod`; `updatedAt` now only versions the og image URLs. Tests: `lib/blog/__tests__/contentUpdate.test.ts`.
4. **Verified 2026-12-05** after the migration was applied: post pages render, BlogPosting has publisher logo + 3 images + honest dateModified, sitemap lastmod uses it; backfill stamped all 33 published posts (1 shows as updated). Still worth running Google's Rich Results Test on 3 live posts after deploy.

**Deploy order:** apply the migration (`npm run prisma:deploy`) **before** deploying this code — the regenerated Prisma client selects the new column, so blog pages error until it exists.

### Phase 3 — Feed & follow ✅ done 2026-12-05

1. **RSS 2.0 feed** at `/blog/feed.xml` (`app/(marketing)/blog/feed.xml/route.ts`, renderer `lib/blog/feed.ts`): latest 50 published posts with title, excerpt, author (`dc:creator`), category + tags, `pubDate`, and the 1200×675 cover crop as `<media:content>`/`<media:thumbnail>`. `lastBuildDate` = latest honest `contentUpdatedAt`. Revalidates every 10 min, CDN-cached 1 h. Tests: `lib/blog/__tests__/feed.test.ts`.
2. **Discovery link.** `buildMetadata` adds `<link rel="alternate" type="application/rss+xml">` (`BLOG_FEED_URL` in `lib/seo.ts`) to every indexable page, so Chrome "Follow" works from any page.
3. **Your to-do after deploy:** add `https://www.remedial-one.in/blog/feed.xml` in Search Console → Sitemaps (Google accepts RSS there), and optionally validate it at validator.w3.org/feed. IndexNow on publish is already wired.

### Phase 4 — Editorial: Discover-worthy titles & content ✅ tooling done 2026-12-05 (writing is ongoing)

1. **Headline guard** — `lib/blog/headline.ts` (`checkHeadline`, tests in `lib/blog/__tests__/headline.test.ts`). Fails: non-acronym ALL-CAPS words, stacked "!!"/"?!", click-bait phrases ("you won't believe", "shocking", "one trick", "teachers hate"…), guaranteed-results promises. Warns: single "!", "This … will …" / "here's why" curiosity gaps, "secret"/hype words, < 30 or > 110 characters. Exam acronyms (CBSE, JEE, NEET…) are allowed. All 33 published titles pass.
   - Live hints under the title in the manual editor / writer studio (`components/blog/HeadlineHints.tsx` in `BlogEditor`) and the AI draft review (`DraftReview`).
   - AI QA: headline rows are added to the QA checklist (`lib/blog-ai/qa.ts`); any fail sets the verdict to NEEDS_REVISION.
2. **Discover title without a migration** — instead of a new `discoverTitle` column, post pages use the human headline (`post.title`) for og:title / twitter:title and keep the keyword-led `seoTitle` for `<title>`.
3. **Content calendar** — new **"Discover calendar"** tab in `docs/seo/Remedial One Keyword & Page Map.xlsx`: 25 rows (Dec 2026 → Nov 2027 plus evergreen), each with window, publish-by date (ahead of the peak), trigger, audience, a guard-clean headline, what the reader gets, a no-text cover idea and the money page to link. Status column uses the same Not given → Given → Written → Published flow as "Blog topics". Exam/result dates other than the Class 10 board dates are marked "confirm before publishing".
4. Mix target stays ~30% timely / 70% evergreen; event rows (e.g. date-sheet release) should go live within 24 h.

### Phase 5 — Page experience on mobile ✅ done 2026-12-05

Measured on a local production build (`next build` + `next start`, 375×812 mobile emulation, no CPU throttling — treat as a floor, re-check with PageSpeed Insights after deploy):

| | Before | After |
|---|---|---|
| First visit to a post after deploy (server response) | 2.8–8.8 s (rendered on demand) | 13–24 ms (prerendered) |
| Cached visit: server response / LCP / CLS | 12 ms / 0.33 s / 0 | same |
| Long tasks during load | 0 | 0 |
| Bottom CTA bar vs WhatsApp button (phone/tablet) | bar covered the WhatsApp button; no bottom padding | WhatsApp inside the bar, floating button hidden while bar shows, page padded 80 px |

1. **Prerender posts.** `blog/[slug]` `generateStaticParams` now returns the newest 100 published slugs (falls back to `[]` if the DB is unreachable at build), so Googlebot / the first Discover visitor after a deploy never waits for a cold render.
2. **Bottom bar** (`components/blog/BlogDemoJumpCta.tsx`): CTA + WhatsApp button in one bar below `lg`; sets `body[data-sticky-bar="wide"]` while shown → `globals.css` pads the page and hides the floating WhatsApp button up to 1023 px. Hides itself (and restores the floating button) while the counselling form is on screen. It's a small persistent bar (~6% of a phone screen), not an interstitial, so it stays within Google's intrusive-interstitial guidance.
3. LCP element is the post excerpt text (not the cover image); CLS stays 0 through scroll.
4. **After deploy:** run PageSpeed Insights (mobile) on 3 posts and watch the Core Web Vitals report in Search Console.

### Phase 6 — Measurement ✅ done 2026-12-05

1. **Search Console** (your task, after deploy): Performance → **Discover** appears once there are enough Discover impressions. Review weekly: impressions, CTR, top pages. It's the only complete Discover count.
2. **Our analytics** (`lib/analytics/visitors/classify.ts`): visits referred by the Android Google app (`com.google.android.googlequicksearchbox`, plus Google Go) are now labelled **"google app / discover"** (channel still *organic*, so channel totals don't move). Discover in Chrome / iOS arrives as plain google.com and stays "google / organic". Lead attribution (`deriveSource`, sent to the CRM) is unchanged.
3. **Admin → Blog → "Google Discover readiness"** card (`components/admin/blog/DiscoverReadinessCard.tsx`, API `GET /api/admin/blog/discover`, logic `lib/blog/discoverReadiness.ts`, `cms.read`): covers ≥1200 px (reads only each image's header; sizes cached per server), headline-guard fails/warnings, and posts published or materially updated in the last 72 h, each with an edit link. First load ≈5 s, then ≈0.3 s.
   - Live data on 2026-12-05: **31/33 covers ready**; 2 posts have no cover ("Best Online English Tuition for CBSE Students – Top Picks", "1-to-1 Remedial Tuition: Close Learning Gaps Faster") and use the branded card; 0 headline problems; 1 post in the 72 h window.

### Phase 7 — Optional, later

- **Web Stories** (`/stories/*`, AMP): Discover has a Stories carousel; good for exam-tips listicles. Only after Phases 1–4 show Discover impressions.
- **Google News / Publisher Center** registration (helps the Discover "Following" feature).
- `follow` feed per category (`/blog/category/[c]/feed.xml`).

## 3. Order of work & ownership

| # | Phase | Effort | Needs migration | Blocker |
|---|---|---|---|---|
| 0 | Global robots + og image | done | no | — |
| 1 | Image gate + multi-ratio | done | no | — |
| 2 | Schema + honest dateModified | done | applied 2026-12-05 | — |
| 3 | RSS feed | done | no | add feed in Search Console after deploy |
| 4 | Headline guard + timely calendar | tooling done; writing ongoing | no | editorial time |
| 5 | Mobile page experience | done | no | PSI check after deploy |
| 6 | Measurement | done | no | Search Console Discover report needs traffic first |

## 4. Success criteria

- 100% of published posts: `max-image-preview:large`, own og:image ≥1200 px, valid Article schema with 3 image ratios.
- Search Console Discover report appears within ~4–8 weeks of publishing timely posts.
- First goal: 10k Discover impressions / month, CTR ≥ 5%; then track leads from blog demo form attributed to Discover sessions.
