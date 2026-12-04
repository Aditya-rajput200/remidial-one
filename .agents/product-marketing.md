# Product Marketing Context

**Document version:** v3
**Last updated:** 2026-12-04

> Auto-drafted from the codebase (homepage, FAQs, /online-tuition data, learning-plan seed, demo pricing, lead-to-learning doc).
> Lines marked **[CONFIRM]** are inferred and need the founder's check. Lines marked **[MISSING]** have no source in the repo yet.

## Product Overview
**One-liner:** Live 1-to-1 online tuition for Indian school students, where a learning-gap assessment decides what the mentor teaches.
**What it does:** Remedial One finds the exact chapters and topics a student hasn't grasped, matches them with a verified mentor, and runs live one-mentor-one-student sessions focused on those gaps. Parents see sessions, mentor feedback and topic-level progress in a dashboard.
**Product category:** Online tuition / home tuition alternative (how parents search: "online tuition", "home tutor for class 10 maths", "remedial classes").
**Product type:** Tutoring service run on its own platform (two-sided: families + mentors).
**Business model:** Hourly fees by class band, paid upfront via Razorpay into a credit balance. Paid demo classes before enrolment.

**Pricing (seeded in DB, per hour):**
| Classes | Plan A (Personalised Learning) | Plan A+ (Premium Academic Care) |
|---------|-------------------------------|----------------------------------|
| 3–5 (Primary) | ₹500 | ₹600 |
| 6–8 (Middle) | ₹700 | ₹840 |
| 9–10 (Secondary) | ₹800 | ₹960 |
| 11–12 (Senior secondary) | ₹900–₹1,200 | ₹1,080–₹1,440 |
Plan A+ = Plan A + study planning, weekly performance analysis, mock exams, dedicated academic counsellor, monthly parent-teacher review. Exact Class 11–12 rate confirmed at counselling.

**Demo pricing (default):** ₹100 covers the first 2 demo classes; each further demo ₹200.

## Target Audience
**Target customers:** Families in India (metro focus: Delhi, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad) with a child in Class 3–12 (confirmed by founder 2026-12-04) on CBSE, ICSE, IGCSE, IB or State boards. NRI families are a target segment too (confirmed).
**Decision-makers:** Parents (usually the one who pays and books). The student is the user.
**Primary use case:** A child is falling behind or scoring below potential in a subject, and the parent wants targeted help, not more of the same classes.
**Jobs to be done:**
- "Find out exactly why my child is weak in maths (or science), and fix that part."
- "Get my child ready for board exams without redoing the whole syllabus."
- "Let me see whether the tuition I'm paying for is actually working."
**Use cases:**
- Remedial support for a weak subject (most common: maths, science)
- Board exam preparation, Class 10 and 12
- Foundation building, Class 3–8
- Skills beyond the syllabus: communication, personality development

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Parent (buyer) | Marks, board results, value for money, proof it's working | Can't tell what's actually going wrong; coaching batches don't fix it | A gap assessment that names the problem, and a dashboard showing it getting fixed |
| Student (user) | Not feeling lost or judged, getting doubts cleared | Afraid to ask in a batch; the class moves on before they're ready | One mentor who goes at their pace |
| Mentor (supply side) | Flexible hours, fair pay, good students | Finding steady students | Verified profile, own availability, matched students |

## Problems & Pain Points
**Core problem:** The child is behind in specific topics, but school, coaching and apps all teach the whole syllabus at a fixed pace, so the gap never closes.
**Why alternatives fall short:**
- Coaching batches: shared pace, no individual attention, the student hides doubts
- Recorded-video apps (BYJU'S and similar): no live teacher, no one adjusting to the child
- Local home tutors: quality varies, no structured tracking, limited to who lives nearby
**What it costs them:** Months of fees for extra classes that don't move marks; lost confidence before board exams.
**Emotional tension:** Parent worry and guilt ("am I doing enough?"), pressure at home, the child feeling "bad at maths".

## Competitive Landscape
**Direct:** 1-to-1 live online tutoring platforms parents compare us to (confirmed): Vedantu 1:1, Cuemath, Filo, UrbanPro and local tutor marketplaces. Also PlanetSpark for skills. Most don't lead with a topic-level gap assessment.
**Secondary:** Coaching institutes and group online batches — cheaper per hour but shared pace.
**Indirect:** Recorded-content apps, YouTube, parents teaching at home — free or cheap, but no one diagnoses or adjusts.

## Differentiation
**Key differentiators:**
- Assessment first: a chapter- and topic-level gap assessment before teaching starts
- Strictly 1-to-1, never a batch
- Verified mentors (application + review + demo before they teach)
- Parent dashboard with topic-level progress, session history and mentor feedback
- Plan A+ adds a dedicated academic counsellor and monthly parent-teacher reviews
**How we do it differently:** Diagnose, then teach only the gaps, then show the gap closing.
**Why that's better:** Faster improvement for less total tuition time, and parents can see it.
**Why customers choose us:** **[MISSING]** — no customer interviews or win reasons recorded yet.

## Objections
| Objection | Response |
|-----------|----------|
| "Is online as good as home tuition?" | 1-to-1 online with a gap-based plan usually closes gaps faster than generic home tuition; and there's no commute. |
| "₹700–₹1,200 an hour is expensive vs coaching." | You pay for the hours that fix the gaps, not months of syllabus re-teaching. Start with a ₹100 demo. **[CONFIRM]** framing |
| "How do I know the teacher is good?" | Mentors are verified and taught a scored demo before going live; the first 2 demo classes cost ₹100 total. |
| "How will I know it's working?" | Parent dashboard: topic-level progress and feedback after every session. |

**Anti-persona:** Families looking for the cheapest group batch, or for pre-recorded content only. JEE/NEET coaching is out of scope for now (founder plans it for the future), so don't promise it in copy.

## Switching Dynamics
**Push:** Marks not improving despite coaching; child afraid to ask doubts in a batch; no visibility into what tuition is achieving.
**Pull:** "Find exactly what's wrong" assessment; one dedicated mentor; progress parents can see.
**Habit:** Already paying a local tutor or coaching centre; school friends go to the same coaching.
**Anxiety:** Online feels less serious; trust in an unknown platform; paying upfront.

## Customer Language
**How they describe the problem:**
- "He's weak in algebra" (real parent phrasing, from founder). Parents name the topic, not just the subject.
- "My child is weak in maths" (used as a site FAQ)
- More verbatim quotes from counselling calls still wanted
**How they describe us:**
- "[MISSING]"
**Words to use:** learning gaps, 1-to-1, one mentor one student, personalised, gap assessment, progress you can see, board exam preparation, concept clarity
**Words to avoid:** "cheap", "guaranteed marks", "crash course", "batch"
**Glossary:**
| Term | Meaning |
|------|---------|
| Learning gap assessment | Topic-level test before teaching that finds what the student hasn't grasped |
| Mentor | The teacher (site copy uses "mentor"; admin also says "teacher") |
| Plan A / Plan A+ | The two hourly fee plans |
| Demo class | Paid trial class before enrolment (₹100 for the first 2) |
| Counselling | Free call where a counsellor understands the need and confirms the plan |

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Caring | Talks about one child, not "students" in bulk | Soft or vague | "Traditional classes are built for a room. Remedial One is built for one student — you." |
| Precise | Names the chapter, the topic, the gap | Jargon | "Fixing the parts that are actually broken." |
| Calm and honest | No hype, no guarantees | Boring | "Growth is visible in the dashboard, not just felt." |
| Parent-respectful | Gives parents visibility and control | Pushy sales | "Visible to parents." |

**Tone by context:**
- Support: warm, quick, specific next step
- Launch: confident, short
- Errors: plain, no blame
- Sales/counselling: diagnose first, recommend second
- Social: practical study and parenting tips
**Terms we own:** learning gap, gap assessment, "one student, one mentor"
**Never use (and why):** "guaranteed results" (can't be promised; consumer-protection risk), "best tutors in India" (unprovable), star ratings or review counts until real reviews exist (a "4.8/5 across 1200+ reviews" line was removed 2026-12-04), "free demo" (demo classes are paid; the free offer is the counselling call)

## Proof Points
**Metrics:** **[MISSING]** — no student outcome numbers yet (e.g. average topic-mastery gain, marks improvement).
**Customers:** **[MISSING]**
**Testimonials:** **[MISSING]** — founder is collecting parent reviews (as of 2026-12-04). Place 2–3 under the homepage hero once they arrive.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Assessment-led | Built: chapter/topic assessment engine + mastery tracking |
| Verified mentors | Built: multi-stage teacher onboarding with scored demo |
| Transparent to parents | Built: parent dashboard, class reports, monthly review (Plan A+) |

## Goals
**Business goal:** Enrol paying students on Plan A / A+.
**Conversion action:** Book a ₹100 demo or free counselling call (via /enroll, /book-counselling, inline lead forms, free learning gap assessment).
**Current metrics:** **[MISSING]** — first-party analytics live at /admin/analytics; pull visitor → lead → demo → enrolled numbers.

## Paid Ads (optional)
**[MISSING]** — no ad account details in the repo. Fill in if/when ads run.

## Learnings
*Decisions and tested lessons. Newest first. Keep it to about 20 active entries.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| | | | | |

## Changelog
*Newest first. One line per revision: what changed and why.*
- v3 (2026-12-04) — Brand Voice: banned fake ratings/review counts and "free demo" wording after removing both from the site.
- v2 (2026-12-04) — Founder answers: class range is 3–12, competitor set confirmed, NRI in scope, JEE/NEET out for now, first verbatim parent quote added, reviews being collected.
- v1 (2026-12-04) — Initial context, auto-drafted from site copy, plan/demo pricing and lead docs.
