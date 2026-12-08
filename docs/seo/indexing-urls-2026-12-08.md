# URLs to submit for indexing — commercial keyword rollout (2026-12-08)

Source: `RemedialOne_Commercial_SEO_Keyword_Research_Updated_Dec2026.xlsx` (Keyword Master → Recommended target URL).

## How to submit

1. **Deploy first.** These changes are local until deployed; Google will index whatever is live.
2. **Sitemap (all pages at once):** Search Console → Sitemaps → submit `https://www.remedial-one.in/sitemap.xml`. It already lists every service page below with lastmod 2026-12-08, and blog posts appear in `sitemaps/blog.xml` as soon as they are published.
3. **Request indexing (priority pages):** Search Console → URL Inspection → paste the URL → *Request indexing*. Google allows roughly 10–12 requests per day per property, so do the P1 list on day 1 and the rest over the next days.
4. **Bing / IndexNow (optional):** `npm run indexnow` after deploy.

## Day 1 — P1 service pages

| URL | Main keywords |
|---|---|
| https://www.remedial-one.in/online-tuition/class-10 | best online classes for class 10 CBSE (260/mo), online tuition for class 10 CBSE (170), online tuition classes for class 10 (90), best online tuition for class 10 (50), ICSE class 10, free demo, admission |
| https://www.remedial-one.in/online-tuition/class-9 | best online tuition for class 9 CBSE (140), online tuition for class 9 (110), online tuition classes for class 9 (110), personal tutor class 9 CBSE |
| https://www.remedial-one.in/online-tuition | best online tuition classes in India (50), online tuition for school students, affordable online tuition, book demo class, best tutor for my child |
| https://www.remedial-one.in/one-to-one-tuition | one to one online tuition (90), private online tutor, individual online tuition, book one to one tuition |
| https://www.remedial-one.in/online-tuition/maths | online maths tuition class 10 (40), maths tutor class 9 (20), personal maths tutor, remedial maths |
| https://www.remedial-one.in/online-tuition/science | online science tuition for class 10 (40), private science tutor |
| https://www.remedial-one.in/remedial-classes | online tuition for weak students, tutor for slow learners, students with learning gaps |

## Day 2 — P2 class and subject pages

| URL | Main keywords |
|---|---|
| https://www.remedial-one.in/online-tuition/class-6 | online tuition for class 6 (140) |
| https://www.remedial-one.in/online-tuition/class-8 | online tuition for class 8 (110), private tutor class 8 |
| https://www.remedial-one.in/online-tuition/class-7 | online tuition for class 7 (90) |
| https://www.remedial-one.in/online-tuition/class-5 | online tuition for class 5 (70) |
| https://www.remedial-one.in/online-tuition/class-11 | online tuition for class 11 (50) |
| https://www.remedial-one.in/online-tuition/class-12 | online tuition for class 12 (40) |
| https://www.remedial-one.in/online-tuition/english | online English tuition for class 8 (20) |
| https://www.remedial-one.in/online-tuition/physics | online physics tutor class 9, physics tuition class 11 |
| https://www.remedial-one.in/online-tuition/chemistry | online chemistry tuition for class 10 |

## Day 3 — P3 pages

| URL | Main keywords |
|---|---|
| https://www.remedial-one.in/online-tuition/biology | online biology tuition for class 10 |
| https://www.remedial-one.in/online-tuition/computer-science | online computer science tutor |
| https://www.remedial-one.in/online-tuition/social-science | online social science tuition class 10 |
| https://www.remedial-one.in/online-tuition/delhi | online tuition classes in Delhi (10) |
| https://www.remedial-one.in/online-tuition/hyderabad | online tuition classes in Hyderabad |

## Refreshed live posts (2026-12-08) — request indexing once deployed changes are live (the DB edit is already live)

| URL | Keywords added |
|---|---|
| https://www.remedial-one.in/blog/online-tuition-fees-india | online tuition fees class 9/10, one to one online tuition fees, personal tutor fees per month, monthly packages, hourly charges, maths tuition fees class 10 |
| https://www.remedial-one.in/blog/my-child-is-weak-in-maths-what-should-i-do | tutor for students weak in maths, my child is weak in maths online tutor |

Note: the fees post states Remedial One's rates "as of 8 December 2026" as static text. If you change prices in /admin/plans, update that table too. Roll back with `scripts/refresh-commercial-posts.ts --restore`.

## After publishing the blog drafts (/admin/blog → Drafts)

Publish all ten together — they link to each other. Then request indexing:

| URL | Keyword |
|---|---|
| https://www.remedial-one.in/blog/choose-online-tuition-class-10 | how to choose the best online tuition for class 10 |
| https://www.remedial-one.in/blog/choose-online-maths-tutor | how to find the right online maths tutor |
| https://www.remedial-one.in/blog/one-to-one-vs-group-tuition | one to one tuition vs group tuition |
| https://www.remedial-one.in/blog/how-one-to-one-online-tuition-works | what is one to one online tuition |
| https://www.remedial-one.in/blog/learning-gap-assessment-for-students | how learning gap assessment helps |
| https://www.remedial-one.in/blog/improve-class-10-maths-personal-tuition | improve class 10 maths with personal tuition |
| https://www.remedial-one.in/blog/questions-to-ask-online-tutor | questions to ask before hiring an online tutor |
| https://www.remedial-one.in/blog/online-tuition-checklist-for-parents | online tuition checklist for parents |
| https://www.remedial-one.in/blog/signs-child-needs-personal-tutor | signs your child needs a personal tutor |
| https://www.remedial-one.in/blog/online-tuition-vs-home-tuition | online tuition vs home tuition |

**Overlap to review before publishing:** three drafts cover ground close to posts that are already live — `one-to-one-vs-group-tuition` ↔ `one-to-one-tutoring-vs-group-classes`, `signs-child-needs-personal-tutor` ↔ `10-signs-your-child-needs-extra-academic-support`, `online-tuition-vs-home-tuition` ↔ `online-tuition-vs-offline-tuition`. To avoid two pages competing, either publish the new one and 301 the old one to it (Admin → Redirects), or merge the new text into the old post and delete the draft.

## Not built (per the sheet's own guardrails)

- `/online-tuition/agra` — the sheet says not to build city pages without local proof; no metrics were returned.
- `/online-tuition/icse-class-10`, `/online-tuition/one-to-one`, `/online-tutors/personal-maths-tutor` — would cannibalise `/online-tuition/class-10`, `/one-to-one-tuition` and `/online-tuition/maths`, which now target those keywords.
