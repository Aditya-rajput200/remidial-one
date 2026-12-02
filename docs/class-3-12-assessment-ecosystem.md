# Class 3–12 Learning, Testing & Assessment Ecosystem — Audit + Architecture

Status: **DESIGN — awaiting approval. No code, schema or migration has been changed.**
Date: 2026-12-01. Scope brief: the "Master Prompt: Class 3–12 Learning, Testing & Assessment Ecosystem".

Guiding decision: **extend the existing assessment engine in `lib/assessment/`, do not build a
second one.** The "College For Me" reference system *is* this engine (built 2026-08-29). It
already has a sound attempt/score/evaluate/publish pipeline; what it lacks is curriculum
structure, question governance, student-initiated (generated/adaptive) tests and a real
mastery model. Every phase below is additive. Mentor-authored tests keep working unchanged.

---

## Part A — Phase 1: Existing system audit

### A1. What exists (keep)

| Area | Where | Verdict |
|---|---|---|
| Catalog | `Subject` → `Chapter` → `Topic` (+ free-text `Question.subtopic`) | Keep. Becomes the *content* layer under a new syllabus layer. |
| Question bank | `Question` (10 types, typed columns + per-type JSON `content` validated by Zod in `lib/validation/question.ts`) | Keep the content contract. Add versioning + review states. |
| Test authoring | `Assessment` → `AssessmentModule` → `AssessmentModuleQuestion` (per-use marks/negative marks), builder UI at `/mentor/assessments/[id]/builder` | Keep. Generated tests will reuse these same tables. |
| Assignment | `AssessmentAssignment` (mentor assigns to specific students) | Keep. |
| Taking | `StudentAssessment` / `StudentQuestionAttempt` / `StudentAnswer` / `AnswerAttachment`; `/assessment/[attemptId]/take` | Keep. Server-authoritative `serverExpiresAt`, autosave, mark-for-review, palette, seeded shuffle all work. |
| Answer-key protection | `lib/assessment/dto.ts` `toStudentQuestionDto` / `toResultQuestionDto` | Keep. Single choke point. Extend for practice-mode reveal. |
| Objective scoring | `lib/assessment/scoring.ts` (pure, DB-free, unit-tested) | Keep. Extend for partial credit + new types. |
| Subjective eval | `Evaluation` (teacher row) + `AIEvaluation` (suggestion only) | Keep. AI can never finalize marks. Add rubric + confidence + audit trail. |
| Results | `AssessmentResult` (per-student publish gate) + Chapter/Topic/Skill/Cognitive/QuestionType metric rows | Keep. |
| Quality signals | `QuestionMetric` (p-value, distractor distribution), `AssessmentMetric` | Keep. Feed into difficulty calibration. |
| Events | `AssessmentEvent` (append-only) | Keep. |
| RBAC | `assessments.read` / `assessments.moderate`, `lib/assessment/access.ts` `assertCanModify` | Keep. Add review/curriculum keys. |
| Parent link | `ParentProfile` + `ParentChildLink`, `/parent/progress` | Reuse for parent visibility. |
| Roles | STUDENT, MENTOR, PARENT, ADMIN, SUPER_ADMIN, CONTENT_MANAGER, … | MENTOR = teacher/educator; CONTENT_MANAGER = question reviewer. |

### A2. Gap analysis

| # | Brief requirement | Current state | Gap |
|---|---|---|---|
| G1 | Board → Class → Subject → Year → Syllabus → Chapter → Topic → Subtopic → Objective | `Chapter` belongs to a `Subject` globally. No board, class, year or syllabus version. `StudentProfile.grade` / `.board` are free text. | **Major.** Need a syllabus layer. |
| G2 | Learning objectives, prerequisites, cross-board mapping | None | **Major.** |
| G3 | 5 difficulty levels, 5 cognitive levels | `QuestionDifficulty` has 4 values. `CognitiveLevel` has 6 Bloom values. | Medium. Add `difficultyLevel Int 1–5` and map cognitive levels for display. |
| G4 | DRAFT → PENDING_REVIEW → APPROVED → RETIRED, reviewer ≠ author | `QuestionStatus` = DRAFT/APPROVED/ARCHIVED. The author can self-approve. | **Major.** |
| G5 | Question versioning; past attempts keep the version they saw | No versions. Scoring fields are locked only while a test using the question is LIVE…RESULT_READY. Once the test is ARCHIVED, editing the question rewrites what old reports display. | **Major (data integrity).** |
| G6 | Diagnostic/practice/remedial/revision/chapter/full/readiness/custom tests | Only mentor-built, mentor-assigned tests | **Major.** No student-initiated tests and no generator. |
| G7 | Deterministic adaptive selection with a recorded reason | None | **Major.** |
| G8 | Mastery levels 1–5, multi-day evidence, recomputed from trusted history | `StudentLearningProfile` keeps a running average per chapter, updated once per publish. Each test weighs the same whatever its size or difficulty. One test sets mastery. Nothing can be replayed. | **Major.** Breaks product rules 5 and 6. |
| G9 | Spaced repetition / retention | None | Major. |
| G10 | Negative marking only when the scheme enables it | **Found, unverified at runtime:** `Assessment.negativeMarkingEnabled` reaches the UI (`attempt.ts:143`), but `submitAttempt` applies `moduleQuestion.negativeMarks` without checking the flag. Harmless while negativeMarks is 0 (the default); wrong if a mentor sets negatives and turns the flag off. | Small bug. Fix in Phase 3. |
| G11 | Partial credit per marking scheme | MATCH_FOLLOWING only (always on). MULTIPLE_CORRECT is all-or-nothing. | Medium. Needs a per-question `markingScheme`. |
| G12 | Rubric-based subjective evaluation with confidence gating | AI returns `suggestedMarks` clamped to max. No rubric, no confidence, no unreadable/OCR-failure state. | Medium. |
| G13 | Score-change audit: reviewer, old, new, reason | `Evaluation` row is overwritten in place. No history. | Medium. Rule 15. |
| G14 | Re-evaluation requests / reopening | `finalizeEvaluation` refuses once a result is PUBLISHED. No request flow. | Medium. |
| G15 | Practice mode with immediate feedback | Keys are only revealed via result visibility, after publish | Medium. Needs safe per-item reveal. |
| G16 | Age-appropriate UI (3–5 / 6–8 / 9–12) | One exam-style player | Medium. |
| G17 | Gamification (XP, streaks, badges) | None | Medium. |
| G18 | New types: sequence, case/passage-based, picture choice | Have MCQ, MULTI, T/F, FILL, MATCH, SHORT, LONG, IMAGE_ANSWER, NUMERICAL, EQUATION | Medium. |
| G19 | Misconception tags | Free-text `tags` only | Medium. |
| G20 | Automated lifecycle tests | 2 unit files (`scoring.test.ts`, `metrics.test.ts`). The Aug-2026 E2E was a manual script. | **Major for "done" criteria.** |
| G21 | Class 3–4 support in marketing | `lib/content/classes.ts` bands start at "5–8" | Small. Needs a product decision, not engine work. |
| G22 | Background jobs | None in stack. Analytics run synchronously in the request. | Constraint. Use Next 16 `after()` for non-blocking recompute plus a daily Vercel cron catch-up. |

**Root cause in one line:** the current engine is a *teacher-paper* system (a person builds a
paper and assigns it). The brief needs a *curriculum-graph + evidence* system: a syllabus graph,
a governed question pool, a generator that builds papers from both, and mastery derived from
evidence. The attempt and scoring core is shared by both.

---

## Part B — Phase 2: Product architecture

### B1. Architecture overview

```mermaid
flowchart LR
  subgraph Curriculum
    BRD[Board] --> SYL[Syllabus<br/>board+class+subject+year+version]
    SYL --> CH[Chapter] --> TP[Topic] --> ST[Subtopic]
    TP --> LO[LearningObjective]
    TP -. prerequisite .-> TP
    TP -. conceptKey .-> CK[(Cross-board concept)]
  end
  subgraph Bank[Question bank]
    Q[Question identity] --> QV[QuestionVersion<br/>immutable once approved]
    QV --> LO
  end
  subgraph Engine
    BP[Blueprint<br/>kind + coverage + difficulty mix] --> GEN[Generator / Selector<br/>deterministic, reasons]
    GEN --> A[Assessment + modules<br/>pins QuestionVersion]
    A --> ATT[Attempt → autosave → submit]
    ATT --> SC[Objective scoring]
    ATT --> EV[Subjective: OCR → rubric AI → confidence gate → educator]
    SC & EV --> RES[AssessmentResult]
  end
  RES --> EVD[(MasteryEvidence<br/>trusted only)]
  EVD --> MAS[TopicMastery 1–5<br/>+ nextReviewAt]
  MAS --> GEN
  MAS --> DASH[Student / Parent / Teacher dashboards]
  RES --> XP[XP ledger · badges · streak]
```

Services map to modules under `lib/` (each pure-function core plus a thin Prisma layer, the same
split as `scoring.ts`):

| Service | Module | New / extended |
|---|---|---|
| Curriculum & syllabus | `lib/curriculum/` | new |
| Question bank & review | `lib/questionbank/` (absorbs question routes' logic) | new, wraps existing |
| Blueprint + generator + adaptive selector | `lib/assessment/generate/` | new |
| Attempt, autosave, submit | `lib/assessment/attempt.ts` | extended |
| Scoring | `lib/assessment/scoring.ts` | extended |
| Subjective evaluation + review | `lib/assessment/evaluation.ts`, `ai/answerEvaluation.ts` | extended |
| Mastery + spaced repetition | `lib/mastery/` | new (replaces `analytics/profile.ts` logic) |
| Recommendations | `lib/mastery/recommend.ts` | new |
| Reports | `lib/assessment/analytics/` | extended |
| Gamification | `lib/gamification/` | new |
| Notifications | existing `Notification` model + `lib/email` | reuse |

### B2. Learning stages (one product, three presets)

Stage is **derived from `classLevel`**, never stored separately: `3–5 → FOUNDATION`,
`6–8 → CONCEPTUAL`, `9–12 → EXCELLENCE`. One `lib/curriculum/stage.ts` preset table drives
engine defaults and UI density:

| Preset | Foundation (3–5) | Conceptual (6–8) | Excellence (9–12) |
|---|---|---|---|
| Diagnostic length | 8–12 Qs, ≤15 min, untimed per Q | 15–20 Qs, ≤25 min | 20–30 Qs, ≤40 min |
| Practice set | 5–8 Qs | 10 Qs | 10–15 Qs |
| Allowed types | MCQ, PICTURE_CHOICE, T/F, FILL, MATCH, SEQUENCE, NUMERICAL (integers) | + MULTI, SHORT, CASE_BASED (light), PASSAGE | all, incl. LONG, IMAGE_ANSWER, EQUATION, case/competency |
| Starting difficulty | L1–L2 | L2 | L2–L3 |
| Negative marking | never | never | only formal/exam-readiness, opt-in |
| Timer | hidden in practice. Gentle "time to wrap up" in diagnostic | visible, soft | exam timer, auto-submit |
| Feedback | instant, encouraging, no % shown | instant in practice, post-test in formal | post-test. Marks + readiness |
| Report | stars/levels, "what you learned" | concept map + gaps | marks, % , difficulty curve, subject readiness |
| Gamification | personal streaks, badges, no leaderboard | optional opt-in challenges | optional, private by default |
| Player | single question per screen, large targets (≥48px), read-aloud button (Phase 6, browser TTS), no palette | palette collapsible | full exam palette, review flags |

Class 11–12 streams (PCM, PCB, PCMB, Commerce, Humanities) are just **subject sets** on the
student's academic profile. No separate engine. Competitive prep (JEE/NEET/etc.) is an optional
`ExamTrack` tag on syllabi and questions that a student opts into. It is never on by default.

### B3. Curriculum hierarchy

```
Board (CBSE, CISCE, state boards…)            ← data, not enum
 └─ Syllabus (board, classLevel 3–12, subject, academicYear, version, status DRAFT/ACTIVE/ARCHIVED)
     └─ Chapter (existing table, gains syllabusId)
         └─ Topic (existing; gains parentTopicId → subtopics, conceptKey)
             ├─ LearningObjective (code, statement, cognitive target)
             ├─ TopicPrerequisite (→ Topic, possibly in a lower class's syllabus)
             └─ Misconception (code, description)
```

Rules:
- **A student's scope = the ACTIVE syllabus for (board, class, subject, year)** selected in onboarding.
  Every generator query filters by `topic.chapter.syllabusId IN scope`. This is enforced in one
  function, `resolveStudentScope()`, which every selection path must call (product rule 1).
- **Cross-board mapping** goes through `Topic.conceptKey` (e.g. `math.fractions.equivalent`). Two
  boards' topics that share a conceptKey are "equivalent". Questions are linked to the
  *learning objective*, and an objective can be linked to topics in several syllabi through
  `ObjectiveTopicLink`. So one well-written question serves CBSE and ICSE without merging their
  official syllabuses. The selector still only sees topics inside the student's syllabus.
- **Syllabus versioning:** publishing a new year's syllabus = clone as DRAFT → edit → ACTIVE (the
  previous one becomes ARCHIVED). Mastery is keyed by `conceptKey` where present, so it
  survives a year rollover. Otherwise it is keyed by topicId.
- **Existing data:** current `Chapter` rows have no syllabus. Migration creates one
  "Unassigned (legacy)" syllabus per subject and attaches them, so mentor tests keep working
  and an admin can re-home chapters later. Nothing is deleted.

### B4. Question bank data model

Split **identity** from **content**:

- `Question` (existing table) = stable identity: id, createdBy, subject/chapter/topic (current
  placement), `currentVersionId`, `status` (lifecycle), usage counters, `QuestionMetric`.
- `QuestionVersion` (new) = everything scoring or display depends on, **immutable once it leaves
  DRAFT**: versionNo, type, text, content JSON (same Zod contract), media, hint, explanation,
  workedSolution, rubric JSON, markingScheme, difficultyLevel 1–5, cognitiveLevel, skills,
  estimatedTimeSeconds, defaultMarks/negativeMarks, objectiveIds, misconception map, source,
  `contentHash`, reviewStatus, reviewedBy/at, reviewNote.

`AssessmentModuleQuestion.questionVersionId` and `StudentQuestionAttempt.questionVersionId`
pin the version. Scoring, results and reports read the **version**, never the live question.
This closes G5.

Lifecycle:

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PENDING_REVIEW: submit (author)
  PENDING_REVIEW --> NEEDS_CHANGES: reviewer requests changes
  NEEDS_CHANGES --> PENDING_REVIEW: author resubmits
  PENDING_REVIEW --> APPROVED: reviewer ≠ author
  APPROVED --> PENDING_REVIEW: edit ⇒ new version v+1 (v stays APPROVED & usable until v+1 approved)
  APPROVED --> RETIRED: retire (still renders in history, never selected)
  RETIRED --> [*]
```

- Only versions in `APPROVED` with `question.status != RETIRED` are selectable. Enforced in the
  selector query and again in `assertSelectable()` at assessment freeze (product rule 2).
- Mentor-built tests keep a grace mode: a mentor may still attach their **own** DRAFT question to
  a test assigned to **their own** students (current behaviour), flagged `UNREVIEWED` in the
  report. Generated/self-serve tests are approved-only. *(Decision D2 below.)*
- **Duplicate detection:** `contentHash` = sha256 of normalized text + sorted option texts. An
  exact hash collision is blocked on submit. Near-duplicates use Postgres `pg_trgm` similarity
  on text (≥0.85) within the same topic and are flagged to the reviewer, not blocked.
- **Variants:** `Question.variantGroupId` groups parametric or reworded siblings. The selector
  treats a group as "seen" once any member is attempted, for N days.
- **Bulk import:** CSV/XLSX → validate every row with the same Zod schemas → dry-run report
  (row errors, duplicates) → commit as DRAFT → enters review. AI-generated questions go through
  the same path (source `AI_GENERATED`) and are never auto-approved.
- **Previous-year papers:** `QuestionVersion.sourceRef` (`{exam:"CBSE", year:2024, paper:"…", qNo:…}`)
  + `isPYQ` filter.

New question types (with Zod content/response schemas and deterministic scorers):

| Type | Content | Scoring |
|---|---|---|
| `PICTURE_CHOICE` | MCQ whose options carry `imageUrl` | as MCQ |
| `SEQUENCE` | items[], correctOrder[] | exact, or partial = longest-correct-subsequence ratio if the scheme allows |
| `CASE_BASED` / `PASSAGE` | stem (text/media) + `childQuestionIds` (each a normal question) | sum of children. Rendered as one card |
| `DIAGRAM` | alias of IMAGE_ANSWER with prompt image | subjective |

**Marking scheme** (per version, overridable per test): `{ partial: "NONE"|"PROPORTIONAL"|"JEE_STYLE", negativeOnWrong: bool }`.
Unanswered = 0, always, unless a scheme explicitly sets `negativeOnUnanswered` (rule from §10).

**Rubric** (subjective): `{ criteria: [{ id, description, maxMarks, keyPoints[] }], totalMaxMarks }`.
`sum(criteria.maxMarks)` must equal marks. Validated on write.

### B5. Difficulty vs mastery framework

Two separate scales (brief §11).

**Question difficulty 1–5** = cognitive demand set by the author and checked by the reviewer.
After ≥30 attempts it is *calibrated* by observed p-value (`QuestionMetric`), banded per class
level. A gap of 2+ levels between authored and observed difficulty flags the question for
review. It is never auto-changed.

| Level | Name | Typical p-value band (for its class) |
|---|---|---|
| 1 | Basic / Foundation | > 0.85 |
| 2 | Easy | 0.70–0.85 |
| 3 | Moderate | 0.50–0.70 |
| 4 | Difficult | 0.30–0.50 |
| 5 | Advanced / HOTS | < 0.30 |

Cognitive display mapping from the existing enum: REMEMBER→Recall, UNDERSTAND→Understanding,
APPLY→Application, ANALYZE→Analysis, EVALUATE/CREATE→HOTS. No enum migration is needed.

**Topic mastery 1–5**, per student × topic, recomputed from evidence:

- **Evidence** = one row per *trusted* scored item: objective auto-scored, or subjective with
  `Evaluation.status = FINALIZED`. AI-only, pending and unreadable items are excluded (rule 5).
  Unpublished formal results count only once published. Practice items count when committed.
- **Score** = recency-weighted (half-life 30 days), difficulty-weighted accuracy:
  `w = 0.5^(ageDays/30) × (0.6 + 0.2·difficulty)`, `s = Σ w·credit / Σ w`.
- **Level gates** (all must hold to *reach* a level):

| Level | Name | Gate |
|---|---|---|
| 1 | Foundation | default / any evidence |
| 2 | Conceptual | s ≥ 0.55 on L1–L2 items, ≥ 4 items |
| 3 | Application | s ≥ 0.65, ≥ 3 correct at L3+, evidence on **≥ 2 distinct days** |
| 4 | Advanced | s ≥ 0.75, ≥ 2 correct at L4+, ≥ 2 distinct days, prerequisite topics ≥ 3 |
| 5 | Mastery | level-4 gates + a **retention check passed ≥ 7 days after** reaching 4 |

- **Hysteresis:** promotion needs ≥ 2 sessions on different days (rule 6). Demotion drops at most
  one level per day, and only when the last ≥ 2 sessions both fall below the lower gate. One
  bad test never demotes permanently.
- **Idempotent recompute:** `recomputeTopicMastery(studentId, topicId)` replays all evidence for
  that pair from source rows. Re-evaluation changes the evidence row (keyed by
  questionAttemptId, unique), then recomputes. Nothing double-counts. This replaces the
  running average in `analytics/profile.ts`. `StudentLearningProfile` stays and is re-derived
  from `TopicMastery`, so existing pages keep working.
- **Spaced repetition:** `nextReviewAt = lastEvidenceAt + interval[level]`, interval =
  1/3/7/14/30 days. A failed review halves the interval and flags the topic.
  "Revision due" = `nextReviewAt ≤ now`.
- **Display:** Foundation shows 1–5 stars with words ("Getting started"… "Super star"). 6–8 shows
  the level name. 9–12 shows level + score.

### B6. Assessment types and lifecycle

New column `Assessment.kind`: `MENTOR_SET` (existing default) | `DIAGNOSTIC` | `PRACTICE` |
`REMEDIAL` | `REVISION` | `CHAPTER` | `FULL_SYLLABUS` | `EXAM_READINESS` | `CUSTOM`. Plus
`Assessment.mode`: `FORMAL` (keys hidden until result) | `PRACTICE` (per-item reveal after commit).
Plus `ownerStudentId` for self-generated tests. A generated test is a normal Assessment, so
attempt, scoring, results and analytics are reused unchanged.

| Kind | Mode | Built from | Adaptive | Counts to mastery |
|---|---|---|---|---|
| DIAGNOSTIC | FORMAL | blueprint over whole syllabus + prerequisites | yes (staircase per topic) | yes (seed) |
| PRACTICE | PRACTICE | chosen topic/chapter + difficulty | block-adaptive | yes |
| REMEDIAL | PRACTICE | weakest topics + their prerequisites, start 1 below mastery | block-adaptive | yes |
| REVISION | PRACTICE | topics with `nextReviewAt ≤ now` | no | yes (retention) |
| CHAPTER | FORMAL | chapter blueprint (coverage + mix) | no | yes |
| FULL_SYLLABUS | FORMAL | weighted syllabus blueprint | no | yes |
| EXAM_READINESS | FORMAL | board paper pattern template (sections, marks, internal choice) | no | yes |
| CUSTOM | either | teacher/student-chosen filters | no | yes if FORMAL or committed |
| MENTOR_SET | FORMAL | mentor builder (today) | no | yes once published |

Every report shows the kind badge, and PRACTICE/DIAGNOSTIC are never labelled "exam result"
(brief §12).

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Generated: blueprint → selector (reasons recorded)
  [*] --> Draft: mentor builder
  Draft --> Live: publish (freeze, pin versions)
  Generated --> Live: auto-frozen on creation
  Live --> InProgress: student starts (serverExpiresAt set)
  InProgress --> InProgress: autosave (idempotent, versioned)
  InProgress --> Submitted: submit / deadline (server-side)
  Submitted --> Scored: objective scored in same txn
  Scored --> AwaitingEval: has subjective
  AwaitingEval --> Scored: all evaluations FINALIZED
  Scored --> Published: auto (generated) or mentor publish
  Published --> Reopened: approved re-evaluation request
  Reopened --> Published: re-finalize (audited, mastery recomputed)
  Published --> [*]
```

### B7. Deterministic adaptive selection

`select(blueprint, studentState, seed) → [{questionVersionId, reasonCode, reasonDetail}]`, a pure
function with unit tests. The seed is `attemptId`, so the same inputs always produce the same paper.

Candidate pool = APPROVED versions ∩ student scope ∩ allowed types for the stage ∩ not retired.
Then a fixed scoring pass:

```
priority = 3·gap(topic)            // 1 − mastery score, weak topics first (remedial)
         + 2·prereqNeed            // prerequisite topic below level 2
         + 2·reviewDue             // nextReviewAt ≤ now
         + 1·objectiveUncovered    // objective never assessed
         − 4·seenRecently          // same question or variant group within 30d
         − 1·exposure              // overall usage, to spread items
difficulty target = clamp(masteryLevel + stepAdjust, stage.min, stage.max)
```

Pick topics by coverage quota first, then within each topic the closest-difficulty unseen item,
breaking ties with `seededRandom`. Each pick records `reasonCode` ∈ {`PREREQUISITE`,
`WEAK_TOPIC`, `RETENTION_CHECK`, `DIFFICULTY_UP`, `DIFFICULTY_DOWN`, `UNTESTED_OBJECTIVE`,
`COVERAGE`, `TEACHER_CHOSEN`}, stored on `AssessmentModuleQuestion`. The student report shows
these in plain words ("Checking something you learned 2 weeks ago").

**Adaptation is block-based, never single-answer:** in DIAGNOSTIC/PRACTICE the server appends the
next block of 3 items after each block is committed. Within a topic:
≥ 2 of 3 correct → difficulty +1. ≤ 1 of 3 → −1, and if already at L1–L2, the next block probes
prerequisites. That separates "conceptual" from "prerequisite" from "application" gaps
(brief §8). The diagnostic stops per topic after 2 direction reversals or 6 items (staircase),
which keeps it short. FORMAL tests are fully generated up front, so every student sees a fixed,
fair paper.

Appending items mid-attempt is allowed only for `ownerStudentId` tests and only through the
server's `appendAdaptiveBlock()`. The `assertStructureEditable` lock still blocks every human
edit path.

### B8. Test player and saving

Reuse `/assessment/[attemptId]/take`. Add a `variant` prop from the stage preset (Foundation
single-card layout, large targets, no palette) and keep the exam layout for 9–12.

Saving hardening (closes "never lose answers"):
- Every autosave carries a client `seq` (monotonic per question). The server stores `StudentAnswer.seq`
  and ignores stale writes, so out-of-order retries are safe.
- The client keeps an **IndexedDB outbox** of unsent saves. It shows "Saved ✓ / Saving… / Offline —
  will retry" per question, retries with backoff, and flushes on `online`/`visibilitychange`.
  On reload, the server state wins and any newer outbox entries are replayed.
- Submit is idempotent (already true) and uses a row lock (`SELECT … FOR UPDATE` on the attempt) so
  concurrent submit and deadline-expiry can't double-score.
- Deadline stays server-side. Accept a grace window of 30 s for saves whose client timestamp is
  before `serverExpiresAt` but which arrived late. Anything else is rejected.
- **Practice reveal:** the `POST …/commit` endpoint locks one item (immutable) and only then returns
  correctness, explanation and solution, through a new `toPracticeRevealDto`. The key is never in
  the take payload (rule 3).

### B9. Evaluation pipeline

```mermaid
flowchart LR
  S[Submit] --> O{objective?}
  O -- yes --> D[Deterministic score] --> T[Trusted]
  O -- no --> U{handwritten?}
  U -- yes --> OCR[OCR/transcribe] --> R{readable?}
  R -- no --> Q[Review queue: UNREADABLE]
  U -- no --> AI
  R -- yes --> AI[Rubric AI per criterion]
  AI --> V{valid JSON, Σ≤max, each crit≤its max, confidence≥0.75?}
  V -- no --> Q2[Review queue: LOW_CONFIDENCE]
  V -- yes --> Q3[Review queue: AI_DRAFT]
  Q & Q2 & Q3 --> E[Educator finalizes] --> T
```

- AI **never finalizes**. That is current behaviour and it stays. Product decision **D4** is whether
  high-confidence AI drafts on *practice* subjective answers may be shown to the student as
  "provisional feedback" (not marks, not mastery).
- The AI output adds `criteria:[{id, marks, evidence}]`, `confidence`, `readability`. The server
  re-validates and clamps. A rubric missing → queue reason `NO_RUBRIC`.
- `EvaluationRevision` (new, append-only): evaluationId, reviewerId, previousMarks, newMarks,
  reason (required on any change after first finalize), createdAt. This closes G13.
- `ReevaluationRequest` (student → reviewer): OPEN/ACCEPTED/REJECTED. Accepting reopens the item,
  the result goes back to UNDER_REVIEW, re-finalizes, and evidence and mastery are recomputed. This closes G14.
- Handwritten uploads stay in **private** Vercel Blob with signed short-lived URLs, viewable only
  by the owner student, their assigned mentor and reviewers.

### B10. Data model — changes (additive)

New tables:

```
Board(id, code UNIQUE, name, kind CENTRAL|STATE|OTHER, isActive)
AcademicYear(id, label UNIQUE "2026-27", startsOn, endsOn, isCurrent)
Syllabus(id, boardId, classLevel SMALLINT 3..12, subjectId, academicYearId, version, status,
         publishedAt, publishedById)  UNIQUE(boardId, classLevel, subjectId, academicYearId, version)
         partial UNIQUE where status='ACTIVE' on (boardId, classLevel, subjectId, academicYearId)
LearningObjective(id, topicId, code, statement, cognitiveTarget, order)  UNIQUE(topicId, code)
ObjectiveTopicLink(objectiveId, topicId)  PK both            -- cross-board reuse
TopicPrerequisite(topicId, prerequisiteTopicId, strength)  PK both, CHECK no self
Misconception(id, topicId, code, description)
ExamTrack(id, code, name)                                    -- JEE/NEET/etc., optional

QuestionVersion(id, questionId, versionNo, status, type, text, content, media, hint,
  explanation, workedSolution, rubric, markingScheme, difficultyLevel, cognitiveLevel, skills,
  estimatedTimeSeconds, defaultMarks, defaultNegativeMarks, contentHash, source, sourceRef,
  isPYQ, createdById, reviewedById, reviewedAt, reviewNote, createdAt)
  UNIQUE(questionId, versionNo); INDEX(status, difficultyLevel); INDEX(contentHash)
QuestionVersionObjective(questionVersionId, objectiveId) PK both
QuestionReviewEvent(id, questionVersionId, actorId, fromStatus, toStatus, note, createdAt)

StudentAcademicProfile(studentId PK, boardId, classLevel, academicYearId, stream?,
  preferredLanguage, examTrackIds[], goals?, consentRecordId?)
StudentSyllabusEnrollment(studentId, syllabusId, enrolledAt) PK both
ParentalConsent(id, studentId, parentUserId?, method, scope[], grantedAt, revokedAt)

MasteryEvidence(id, studentId, topicId, conceptKey?, objectiveId?, questionAttemptId UNIQUE,
  questionVersionId, difficultyLevel, credit 0..1, kind, mode, occurredAt, trusted)
  INDEX(studentId, topicId, occurredAt)
TopicMastery(studentId, topicId, level, score, evidenceCount, distinctDays, lastEvidenceAt,
  nextReviewAt, reachedLevelAt, updatedAt)  PK(studentId, topicId); INDEX(studentId, nextReviewAt)
StudentRecommendation(id, studentId, topicId?, kind, reasonCode, evidenceRef, dueAt, status)

EvaluationRevision(id, evaluationId, reviewerId, previousMarks, newMarks, reason, createdAt)
ReevaluationRequest(id, questionAttemptId, studentId, reason, status, resolvedById, resolution, …)

XpLedger(id, studentId, amount, reason, sourceKey UNIQUE, createdAt)   -- idempotent awards
Badge(id, code UNIQUE, name, stageMask, criteria JSON) ; StudentBadge(studentId, badgeId, awardedAt) PK
StudentDailyActivity(studentId, date, minutes, itemsCommitted) PK  -- streaks, daily goals
QuestionBookmark(studentId, questionId, note?, createdAt) PK
```

Changed tables (all nullable/defaulted, so the migration is non-breaking):

```
Chapter            + syllabusId? (FK)  — legacy rows → "Unassigned (legacy)" syllabus
Topic              + parentTopicId?, conceptKey?, order already exists
Question           + currentVersionId?, variantGroupId?, status gains PENDING_REVIEW/NEEDS_CHANGES/RETIRED
                     (ARCHIVED kept as alias of RETIRED for old rows)
QuestionType       + PICTURE_CHOICE, SEQUENCE, CASE_BASED, PASSAGE, DIAGRAM
Assessment         + kind (default MENTOR_SET), mode (default FORMAL), ownerStudentId?,
                     syllabusId?, blueprint Json?, markingScheme Json?
AssessmentModuleQuestion + questionVersionId (backfilled), reasonCode?, reasonDetail?
StudentQuestionAttempt   + questionVersionId (backfilled), committedAt? (practice lock)
StudentAnswer            + seq Int default 0
Evaluation               + queueReason?, confidence?, rubricScores Json?
AIEvaluation             + criteria Json?, confidence?, readability?
StudentProfile.grade/board (free text) stay; StudentAcademicProfile becomes the source of truth.
```

Backfill (in the same migration SQL): one `QuestionVersion v1` per existing Question copying
current fields, with status APPROVED if the question was APPROVED, else DRAFT. Point
`currentVersionId`, `AssessmentModuleQuestion.questionVersionId` and
`StudentQuestionAttempt.questionVersionId` at v1. Map `difficulty` → `difficultyLevel`
(EASY 2, MEDIUM 3, HARD 4, VERY_HARD 5). **The live-Neon rule applies:** SQL is generated
offline with `prisma migrate diff`, and you apply it with `migrate deploy`.

Transactions: freeze/generate, submit+score, finalize+revision+recompute-result, and
commit-practice-item each run in a single `$transaction`. Mastery and XP recompute runs in
`after()` (non-blocking, rule "don't block submission"), plus a nightly cron that recomputes any
student whose `MasteryEvidence.max(createdAt) > TopicMastery.updatedAt` (self-healing).

### B11. API surface (new / changed)

All routes validate session, role/permission, ownership and Zod input, and are rate-limited per
user (autosave 10/s burst, generate 20/h).

| Area | Method + path | Who |
|---|---|---|
| Onboarding | `GET /api/curriculum/options?board&class` · `PUT /api/student/academic-profile` | student / parent / counsellor |
| Syllabus | `GET /api/syllabi/:id/tree` · `POST/PATCH /api/admin/syllabi` · `POST /api/admin/syllabi/:id/publish` · `POST /api/admin/syllabi/:id/clone` | read: any auth; write: `curriculum.manage` |
| Objectives/prereqs | `POST/PATCH/DELETE /api/admin/topics/:id/{objectives,prerequisites,misconceptions}` | `curriculum.manage` |
| Question bank | existing `/api/questions` extended · `POST /api/questions/:id/versions` (edit ⇒ new version) · `POST /api/question-versions/:id/{submit,approve,request-changes,retire}` · `POST /api/questions/import` (dry-run + commit) · `GET /api/questions/export` | author: MENTOR/CONTENT_MANAGER; review: `questions.review` (≠ author) |
| Generate | `POST /api/student/practice` (kind, scope, difficulty?, count?) → attemptId · `POST /api/assessments/generate` (teacher blueprint) | student self; mentor for own students |
| Attempt | existing start/take/autosave/submit · `POST /api/student/attempts/:id/items/:mqId/commit` (practice) · `POST …/next-block` (adaptive) | owner only |
| Results | existing `/api/student/results/:attemptId` + `selectionReasons`, mastery deltas | owner, linked parent, assigned mentor |
| Mastery | `GET /api/student/mastery?subject` · `GET /api/student/today` (dashboard: plan, due revisions, streak) | owner / parent / mentor |
| Review | `GET /api/review/evaluations?reason` · `PATCH /api/evaluations/:id` (+reason) · `POST /api/student/reevaluation-requests` · `PATCH /api/review/reevaluation-requests/:id` | reviewer / mentor |
| Teacher | `GET /api/mentor/students/:id/mastery` · `GET /api/mentor/gaps?subject` · `POST /api/mentor/recommendations` | assigned mentor |
| Parent | `GET /api/parent/children/:id/learning` (read-only summary) | linked ACTIVE parent |
| Analytics | `GET /api/admin/assessment-analytics/{coverage,question-quality,gaps,completion}` | `assessments.read` |

New permission keys: `curriculum.manage`, `questions.review`, `questions.import`,
`assessments.generate`, `evaluations.review`, `evaluations.reopen`. Defaults:
CONTENT_MANAGER → curriculum/review/import. MENTOR → generate (own students), evaluations.review
(own students). ADMIN → read only, as today. SUPER_ADMIN → all. *(Needs `prisma db seed` after
deploy. Note that `seedRolePermissions` deletes grants that are not in defaults.)*

### B12. Pages and components

**Student:** `/student/onboarding/academic` (3 steps; parent-assist toggle) ·
`/student/dashboard` → "Today" card (recommended practice, revision due, continue) + mastery strip
+ streak · `/student/learn/[subject]` syllabus explorer (chapters → topics with mastery stars) ·
`/student/practice` practice centre (pick topic/chapter/difficulty, or "Start my recommended set") ·
`/student/diagnostic` · existing `/student/assessments` (+ kind filter) · `/assessment/[attemptId]/take`
(stage variants) · `/student/assessments/[id]/result` (+ "why this question", next steps) ·
`/student/progress` mastery over time · `/student/bookmarks` · `/student/achievements`.

**Educator:** `/mentor/students/[id]/learning` · `/mentor/gaps` (class-wide gaps for their students) ·
existing builder + "Generate from blueprint" · existing evaluation queue + reasons, rubric panel,
revision history · `/mentor/question-bank` (+ versions, submit for review).

**Content/admin:** `/admin/curriculum` (boards, years, syllabi tree editor, coverage heatmap =
approved questions per objective × difficulty) · `/admin/question-review` (queue, diff between
versions, duplicate warnings) · `/admin/question-import` · `/admin/assessment-analytics`.

**Parent:** `/parent/progress` gains a per-child "Learning" tab (subjects improving, topics needing
support, consistency, recommended activities). Read-only.

**Shared components** (`components/assessment/`, `components/learning/`): `StageProvider`
(preset context), `QuestionRenderer` (all types, KaTeX, media), `AnswerInput` (extended),
`QuestionPalette`, `SaveStatusIndicator`, `MasteryBadge` (stars/levels/score by stage),
`TopicMasteryGrid`, `SyllabusTree`, `RecommendationCard`, `DifficultyChart`, `RubricEditor`,
`RubricScorer`, `VersionDiff`, `CoverageHeatmap`, `StreakChip`. All reuse the existing design
system (`components/ui/*`), sonner toasts (`lib/toast.ts`), `useApi` SWR cache and loading.tsx
conventions.

### B13. User journeys

**Student (Class 4):** parent signs in → onboarding (board CBSE, Class 4, Maths/English/EVS) →
"Let's see what you know!" 10-question picture-friendly diagnostic → stars per topic → Today card:
"Practice: Fractions (5 questions)" → instant friendly feedback per question → streak +1, badge.

**Student (Class 10):** onboarding (CBSE, 10, Science+Maths, goal: boards) → 25-Q diagnostic →
mastery map → dashboard shows 2 weak topics + 1 revision due → remedial set (starts at
prerequisites) → weekly chapter test (formal, timed) → report with marks, difficulty curve and
readiness → requests re-evaluation on a long answer → reviewer adjusts with a reason → mastery
recomputes.

**Educator:** writes 10 questions → submits → CONTENT_MANAGER approves → mentor generates a chapter
test from a blueprint for their students → evaluates subjective answers (AI draft + rubric) →
publishes → views gaps across their students → assigns remedial practice.

**Parent:** opens child's Learning tab → sees "improving in Maths, needs support in Grammar:
tenses" → recommended 10-minute activity → weekly email digest (opt-in, existing email infra).

### B14. Gamification rules

XP is awarded through `XpLedger` with a unique `sourceKey`, so each award happens exactly once:
first correct commit per question-version (+10), completing a set with median time per item ≥
3 s (+20), reaching a new mastery level (+50), daily goal met (+15). **No XP** for repeated
attempts of the same question within 7 days, for items answered in < 2 s, or for sets
abandoned under 50 %. Streak = consecutive local days with ≥ 1 committed item. Leaderboards
are off by default, private to opted-in 6–12 users, and never public for 3–5.

### B15. Security, privacy, child safety

- Ownership: every student read goes through `assertOwnAttempt` / `assertCanViewStudent(viewer,
  studentId)` (self, ACTIVE parent link, assigned mentor, permission holder).
- Answer keys: only `dto.ts` serializers may emit question data. A CI test asserts that no
  student/parent route payload contains `correctOptionIds|correctAnswer|acceptedAnswers|
  correctValue|correctPairs|correctOrder|rubric|workedSolution` before reveal.
- Scores: only `finalizeEvaluation` and `reopen` can change marks. Both write `EvaluationRevision`
  plus an `AuditLog` entry. Parents never can, and mentors only for their students.
- Minimal PII: academic profile collects no DOB, address or phone beyond what exists.
  `ParentalConsent` is required before handwritten uploads or AI evaluation for students under 18
  (DPDP Act 2023 verifiable consent for children: **confirm with counsel**, D5).
- AI data: send only answer text/image and rubric, with no names or IDs. Store the raw response
  for audit with a retention cap.
- Rate limits on autosave, generate, import and AI-suggest. Uploads are MIME/size-checked and
  stored in private blob.

### B16. Testing plan (must pass before a phase is called done)

Vitest unit tests (pure cores): scoring for every type, partial and negative marking (incl. the G10
fix), unanswered = 0, the selector (determinism by seed, scope filter, no unapproved, no repeats,
reason codes, block adaptation up/down/prereq probe), mastery (gates, multi-day rule, hysteresis,
idempotent replay, re-eval no double count), spaced intervals, XP idempotency/anti-guess, rubric
validation, AI-output validation/confidence gating.

Integration tests against a **disposable Postgres** (Neon branch or local Docker, never the live
DB): onboarding → scope; question submit/approve/version/retire; generate → start → autosave
(stale seq, offline replay) → concurrent double submit → deadline expiry; practice commit
reveal; subjective → queue → finalize → revision → publish → re-eval → mastery recompute;
access-control matrix (student A vs B, parent unlinked/linked, mentor unassigned/assigned,
admin read-only); answer-key leak scan.

Playwright: take-flow at 375 / 768 / 1280 widths, Foundation variant tap targets, offline
toggle during a test. *(Playwright is not in the repo yet. Adding it is part of Phase 8.)*

---

## Part C — Phased roadmap

Each phase ends with: migration SQL (offline, for you to apply), tests green, and a delivery-log
entry appended here (what was built, files changed or added, DB changes, APIs, tests, what's
pending).

| Phase | Builds | Depends on | Size |
|---|---|---|---|
| **3a Curriculum** | Board/Year/Syllabus/Objective/Prereq/Misconception tables + legacy backfill, `resolveStudentScope`, admin syllabus editor, academic onboarding | — | M |
| **3b Question governance** | QuestionVersion + backfill, review workflow + queue, duplicate hash/trigram, import/export, new types, marking schemes, fix G10 | 3a | L |
| **3c Generator core** | Blueprints, deterministic selector + reasons, generated assessments (CHAPTER/FULL/CUSTOM), practice commit/reveal, autosave seq + outbox | 3b | L |
| **4 Adaptive & mastery** | MasteryEvidence/TopicMastery, recompute + cron, diagnostic staircase, remedial/revision, spaced repetition, recommendations | 3c | L |
| **5 Advanced assessment** | Rubric AI + confidence gate, review reasons, EvaluationRevision, re-evaluation requests, exam-readiness templates, PYQ | 3b, 4 | M |
| **6 Student experience** | Stage presets + player variants, Today dashboard, syllabus explorer, practice centre, mastery views, bookmarks, XP/streaks/badges | 4 | L |
| **7 Educator & parent** | Mentor gaps/student learning, coverage heatmap, assessment analytics, parent Learning tab + digest | 4, 5 | M |
| **8 Hardening** | Integration test DB, Playwright, leak scan in CI, load test generate/autosave, index review | all | M |

**Critical path:** 3a → 3b → 3c → 4 → 6. Phases 5 and 7 can run alongside 6.

### C1. The real bottleneck is content, not code

The engine is empty without an **approved, objective-tagged question bank**. Rough minimum for
a usable adaptive experience is ~ 8 approved questions × 5 difficulty levels per topic. For
CBSE alone, Classes 3–12 core subjects come to roughly 1,500–2,500 topics, so ~ 60–100k
questions. A realistic launch is **one board × a few classes × 2–3 subjects**, with the
coverage heatmap showing where the selector is starved (the selector falls back to adjacent
difficulty and says so rather than failing). Sourcing (in-house authors, licensed bank,
AI-draft + human review) is decision **D1**.

---

## Part D — Risks, edge cases, dependencies

| Risk / edge case | Mitigation |
|---|---|
| Thin bank → repeated questions / off-level picks | Coverage heatmap, adjacent-difficulty fallback with reason `FALLBACK_DIFFICULTY`, block generation when < N candidates and tell the student kindly |
| Versioning backfill on live DB | Additive SQL, nullable-first then backfill then NOT NULL in a second migration after verification |
| Concurrent dev on `schema.prisma` | Re-read the schema before each edit and integrate additively (standing rule) |
| Mid-attempt question retired | Attempts pin versions, so it's unaffected |
| Syllabus changes mid-year | New syllabus version. Students migrate on next onboarding confirm. Mastery is keyed by conceptKey |
| Student changes class/board | Scope recomputed. Old mastery kept and shown as "previous class" |
| Re-evaluation after mastery promotion | Evidence row replaced → full recompute (may demote by ≤ 1 per hysteresis rule, with no notification spam) |
| Timezone streak edges | Streak by student's IANA zone (default Asia/Kolkata) |
| Synchronous analytics cost at practice volume | Scoring stays sync. Mastery/XP/metrics go through `after()` + nightly self-heal cron (needs Vercel cron; plan question already open) |
| OCR quality for Hindi / handwriting | Readability gate → human review. Never score unreadable |
| AI provider outage | Evaluation simply stays in queue (current behaviour) |
| Children's data (DPDP) | Consent record, minimal PII, private uploads. Legal review (D5) |
| Gaming the system (guessing, retake farming) | XP rules B14. Practice evidence weight lower when time-per-item < 3 s |
| Pre-existing negative-marking flag bug (G10) | Fixed and tested in 3b |

**Technical dependencies:** Postgres `pg_trgm` extension (Neon supports it), Next 16 `after()`,
Vercel cron (plan tier: open question), an OCR-capable model behind `lib/ai/provider.ts`,
Playwright (dev dependency), a disposable test database.

---

## Part E — Decisions needed before Phase 3a

- **D1 Content sourcing & launch scope:** which board(s), classes and subjects first, and who
  authors/reviews questions? *(Recommendation: CBSE, Classes 6–10, Maths + Science first. Then
  Classes 3–5 Maths/English. AI-drafted, human-reviewed.)*
- **D2 Unreviewed mentor questions:** may mentors keep using their own DRAFT questions in tests
  for their own students (flagged), or must every question be approved? *(Recommendation: allow,
  flagged. Mastery counts them at half weight.)*
- **D3 Self-serve access:** can every student generate practice/diagnostics, or only
  enrolled/paying ones? Can leads take a diagnostic, given the `/learning-gap-assessment`
  marketing page? *(Recommendation: diagnostic for all signed-in students incl. leads, practice
  for enrolled.)*
- **D4 Provisional AI feedback** on practice subjective answers (feedback only, no marks, no mastery): yes/no.
- **D5 Parental consent** mechanism under DPDP: checkbox by the parent account vs OTP-verified consent.
- **D6 Class 3–4 marketing band:** add a "Classes 3–4" band to `lib/content/classes.ts`, or keep
  the engine supporting them without marketing pages for now.

---

## Appendix — delivery log

*(Empty. Entries are appended as phases land.)*

### Phase 3a — Curriculum layer (deployed to the DB 2026-12-02; signed-in UI walkthrough and DB integration tests pending)

Done:
- **Schema + migration** `prisma/migrations/20261202090000_curriculum_layer` (generated offline; apply with `npx prisma migrate deploy`, then `npx prisma db seed`). New: Board, AcademicYear, Syllabus, LearningObjective, TopicPrerequisite, Misconception, StudentAcademicProfile, StudentAcademicSubject. Chapter gains `syllabusId?`, Topic gains `parentTopicId?` + `conceptKey?`. Hand-written: classLevel CHECKs, partial unique indexes (legacy chapter names, one ACTIVE syllabus per tuple, one current year).
- **Deviation from §B3:** legacy chapters stay `syllabusId = NULL` instead of moving into a fake "Unassigned" syllabus. An admin can adopt them into a syllabus with the `adoptLegacyChapters` op. `ObjectiveTopicLink` is deferred to 3b, where questions attach to objectives. `conceptKey` covers cross-board mapping for now.
- **lib/curriculum/**: `stage.ts` (presets), `graph.ts` (cycle check, nesting, codes, reorder), `policy.ts` (DRAFT/ACTIVE/ARCHIVED edit rules), `syllabus.ts` (CRUD, publish/archive/clone, tree, op dispatcher), `catalog.ts` (boards, years), `scope.ts` (`resolveStudentScope` + `scopeTopicWhere`, fails closed), `academicProfile.ts` (self / approved parent / staff access), `errors.ts` (503 when the migration isn't deployed).
- **APIs**: `/api/admin/curriculum` (+ `boards`, `years`, `syllabi`, `syllabi/[id]` with `ops|publish|archive|clone`, `topics/search`), all behind `curriculum.manage`. `/api/curriculum/options` and `/api/curriculum/syllabi/[id]` (ACTIVE only for non-managers). `/api/academic-profile/[studentRef|me]`.
- **Permission** `curriculum.manage` (CONTENT_MANAGER; SUPER_ADMIN via all). Needs `prisma db seed`.
- **Existing code touched**: `app/api/subjects/[id]/chapters` now lists and counts legacy chapters only. `app/api/chapters/[id]/topics` POST refuses syllabus chapters. `prisma/seed.ts` uses find-then-create for legacy chapters and seeds CBSE/CISCE plus the 2026-27 and 2027-28 years. `lib/api/respond.ts` maps curriculum errors. `lib/audit/actions.ts` adds curriculum actions.
- **Tests**: `lib/curriculum/__tests__/curriculum.test.ts` (20 tests: stages, cycles, tree, policy, scope, profile validation). `tsc` and eslint are clean. The full vitest suite passes (222 tests). Dev-server smoke test: every new API returns 401 without a session, `/admin/curriculum` and `/student/onboarding/academic` redirect to login, and the server logged no errors.

- **UI**:
  - `/admin/curriculum`: tabs for syllabi (filters + create draft), boards (add, hide/activate) and academic years (add, make current), plus an admin nav entry gated on `curriculum.manage`.
  - `/admin/curriculum/[id]`: tree editor. Chapters, topics and one level of subtopics with rename, reorder and delete (delete only in drafts). Per topic: concept key, learning objectives with cognitive level, misconceptions, and a prerequisite search across syllabi. Publish, clone (new version or another year), archive and delete-draft actions, plus a panel to adopt unassigned legacy chapters.
  - `/student/onboarding/academic`: 3-step wizard (class and board → subjects with "syllabus ready / coming soon" → optional language, goals, difficult topics, exam, competitive tracks). Large touch targets, and copy for Classes 3–5 invites a parent to help.
  - `AcademicSetupPrompt` on `/student/dashboard`: asks for setup, or summarises the profile with an Edit link. It renders nothing if the curriculum API is unavailable.
  - Shared client types are in `components/curriculum/types.ts`.

Pending (3a):
- Click through both flows signed in as a content manager and as a student. Not done yet: the user chose to skip it on 2026-12-02.
- Integration tests against a disposable DB (publish atomicity, clone, access matrix).
- A parent-facing screen for editing a child's profile (the API already allows APPROVED parents). This lands with the Phase 7 parent tab.

**Deployment note (2026-12-02):** the curriculum tables reached the live DB through `prisma db push`, which skipped the hand-written tail of the migration. Repaired with `prisma/fixups/20261202_curriculum_constraints.sql` (3 partial unique indexes and 5 CHECKs, verified present), then `prisma migrate resolve --applied 20261202090000_curriculum_layer`. Seed verified: CBSE and CISCE, 2026-27 (current) and 2027-28, and `curriculum.manage` granted to CONTENT_MANAGER and SUPER_ADMIN. **Don't use `db push` on this DB.** It skips anything Prisma can't model (partial indexes, CHECKs, functions such as `next_student_code()`).

### Phase 3b — Question governance (deployed to the DB 2026-12-02; signed-in walkthrough and DB integration tests pending)

Apply in this order (live DB, use `migrate deploy`, never `db push`):
1. `npx prisma migrate deploy` (applies `20261202150000_question_versioning`; your `20261202120000_blog_writer_studio` goes with it)
2. `npx tsx --tsconfig tsconfig.json scripts/backfill-question-hashes.ts` (content hashes for the backfilled v1 rows)
3. `npx prisma db seed` (grants the new `questions.review` permission)

Until step 1 runs, any server on this code will 500 on question and assessment screens, because Prisma selects the new `Question` columns.

Done:
- **Schema**: `QuestionVersion` (immutable snapshot: type, text, content, media, hint, explanation, workedSolution, rubric, markingScheme, difficulty + difficultyLevel 1–5, cognitive, skills, time, marks, source/sourceRef/isPYQ, contentHash, review fields), `QuestionVersionObjective`, `QuestionReviewEvent`, and the `QuestionReviewStatus` enum (DRAFT/PENDING_REVIEW/NEEDS_CHANGES/APPROVED). `QuestionType.SEQUENCE`. `Question` gets `difficultyLevel`, `currentVersionId`, `reviewedVersionId` and `variantGroupId`. `AssessmentModuleQuestion` and `StudentQuestionAttempt` get a `questionVersionId` pin (ON DELETE RESTRICT). The migration adds pg_trgm with a trigram index on `Question.text`, plus difficulty CHECKs. **Backfill:** every question gets v1 (reviewStatus DRAFT, so nothing counts as peer-reviewed), tests already past DRAFT/REVIEW are pinned to v1, and so are all existing attempts.
- **Two meanings of "approved"** (D2 default applied): `Question.status` stays the author's "ready for my own tests" flag. Mentors keep using their own questions in their own tests, as before. `QuestionVersion.reviewStatus` / `Question.reviewedVersionId` is the independent review. Only reviewed versions will be selectable by the 3c generator.
- **Versioning** (`lib/questionbank/versioning.ts`, the only writer): edits to a DRAFT/NEEDS_CHANGES version that nothing pins update it in place. Any other edit forks version N+1. Placement, tags, purpose and status never fork. A test is pinned at publish (`freezeAssessmentQuestions`), and each attempt copies its pin at start. The old "scoring fields locked while live" rule is gone, because pins now protect history.
- **Readers moved onto the pinned version** (`lib/assessment/questionView.ts` `effectiveQuestion`): the take payload, autosave validation, submit scoring, evaluation recompute, the AI evaluation prompt (now also given the structured rubric), the mentor evaluation queue, and student results.
- **Review workflow** (`lib/questionbank/review.ts` + `reviewRules.ts`): before a submission is accepted, the question must sit under a syllabus topic and have an explanation (objective types), or a rubric whose criteria add up to the question's marks (written types). Exact duplicates also block it. The reviewer must not be the author, which is enforced server-side. Approve sets `reviewedVersionId`. Request-changes needs a note. Every step writes a `QuestionReviewEvent` and an audit log entry. Authors can withdraw a pending submission.
- **Duplicates**: exact match by `contentHash` (normalized stem + sorted options, `lib/questionbank/hash.ts`) is a warning at create and a block at submit or import. Near matches by trigram similarity are advisory only (shown on create and in the review queue).
- **Scoring**: per-version `markingScheme.partial` (NONE/PROPORTIONAL). MULTIPLE_CORRECT proportional credit = (hits − wrong picks)/correct. SEQUENCE is exact, or (LCS−1)/(n−1). MATCH_FOLLOWING keeps its old proportional default. Repeated pairs no longer inflate MATCH scores. **G10 fixed:** negative marks apply only when `Assessment.negativeMarkingEnabled`. Unanswered still scores 0. Stored marks no longer read "-0".
- **Answer-key safety**: `correctOrder` is stripped, and SEQUENCE items are always scrambled for students (never in answer order, even with option shuffling off). That includes results that hide answers.
- **Picture choice**: MCQ/MULTIPLE_CORRECT options can carry `imageUrl`. It isn't a separate type.
- **Import/export** (`lib/questionbank/csv.ts`, pure, with a client-side preview; `importExport.ts`): a documented CSV template covering all types except CASE/PASSAGE. Dry run checks for duplicates against the bank and within the file. Commit creates DRAFT, unreviewed questions in the importer's bank, up to 500 rows. Export includes answer keys (teacher-only), and "all" needs `assessments.read`.
- **APIs**: `POST /api/questions/[id]/review` (submit/withdraw), `GET /api/review/questions`, `POST /api/review/question-versions/[id]`, `POST /api/questions/import`, `GET /api/questions/export`, `GET /api/curriculum/syllabi` (published syllabi; drafts too for curriculum managers). The question routes now also accept CONTENT_MANAGER. `GET /api/questions/[id]` returns the version history. Create returns duplicate hints. PATCH reports `forkedVersion`.
- **Pre-existing bug fixed:** `updateQuestionSchema` injected defaults (difficulty MEDIUM, skills [], marks 1…) into every PATCH, which silently reset those fields on any partial edit.
- **UI**:
  - Question editor: 1–5 difficulty, SEQUENCE editor, option pictures, a partial-credit toggle, a rubric editor (shows the total against the marks), worked solution, and syllabus → chapter → topic → objectives classification.
  - Question bank: version and review badges, reviewer notes, Mark ready, Send for review / Withdraw, version history, review-status filter, Import / Export.
  - CSV import page with a template download.
  - `/admin/question-review` queue: answer-key view, rubric, objectives, comparison with the approved version, near duplicates, approve / send back. Your own questions are listed but can't be decided.
  - `/admin/question-bank` for the content team.
  - Nav entries gated on `questions.review`.
  - The student player supports SEQUENCE (large up/down targets, "Keep this order") and picture options.
- **Permission** `questions.review` → CONTENT_MANAGER (SUPER_ADMIN via all).
- **Tests**: `lib/questionbank/__tests__/questionbank.test.ts` (26 tests: schemes, SEQUENCE, G10, version overlay, answer-key leaks, hashing, difficulty map, update-schema defaults, CSV parse/build/round-trip, review rules). The full suite passes (259). `tsc` and eslint are clean. Smoke test on the running dev server: all new APIs return 401 without a session and the new pages redirect to login.

Not done / deferred:
- The migration and hash backfill haven't been run, and no flow has been tried signed in (no test accounts on the live DB).
- CASE_BASED / PASSAGE types (stem + child questions) are moved to Phase 5 with exam readiness. Misconception tagging of MCQ distractors is not built yet (it lands with the 3c/4 analytics that use it). Notifying authors when a review is decided needs new `NotificationType` values and is not built.
- Integration tests against a disposable DB (fork-vs-edit-in-place, pin on publish, concurrent edits) are still pending.

**Deployment note (2026-12-02):** `migrate deploy` applied `20261202120000_blog_writer_studio` and `20261202150000_question_versioning`. Hash backfill ran, with 0 rows to hash because the live bank had 0 questions, 0 test questions and 0 attempts, so the v1 backfill and pinning had nothing to touch. The seed granted `questions.review` and `curriculum.manage` to CONTENT_MANAGER and SUPER_ADMIN. Verified: pg_trgm and its trigram index, the 3 CHECK constraints, and `migrate status` up to date. `/blog` now loads (it previously failed on the missing WriterProfile table).

### Phase 3c — Test generator + practice mode (deployed to the DB 2026-12-02; signed-in walkthrough and DB integration tests pending)

Apply: `npx prisma migrate deploy` (`20261202190000_generated_assessments`, additive). No seed or backfill is needed. Until it runs, any server on this code will 500 on assessment screens (new `Assessment` columns).

Done:
- **Schema**: enums `AssessmentKind` (MENTOR_SET default + DIAGNOSTIC/PRACTICE/REMEDIAL/REVISION/CHAPTER/FULL_SYLLABUS/EXAM_READINESS/CUSTOM) and `AssessmentMode` (FORMAL/PRACTICE). `Assessment` gets kind, mode, ownerStudentId, syllabusId and blueprint. `AssessmentModuleQuestion` gets reasonCode/reasonDetail. `StudentQuestionAttempt` gets committedAt. `StudentAnswer` gets seq.
- **Selector** (`lib/assessment/generate/selector.ts`, pure, 13 tests): seeded and deterministic. It spreads coverage across topics (largest-remainder apportionment with overflow redistribution), deals the difficulty mix's levels across slots, and chooses within a topic by recency (avoids anything seen in the last 30 days while alternatives exist), then difficulty fit, then untested objectives, then exposure, then a seeded tie-break. A variant group counts as one question. It never leaves the requested topics, never pads, and reports `shortfall`. Every pick gets a reason: COVERAGE, UNTESTED_OBJECTIVE, REVISIT, FALLBACK_DIFFICULTY or FALLBACK_COVERAGE (Phase 4 adds WEAK_TOPIC, PREREQUISITE and RETENTION_CHECK), plus a plain-language sentence.
- **Blueprints** (`blueprint.ts`, pure, 5 tests): per-kind validation and defaults from the stage presets (practice size, balanced test mix per stage, a mix centred on a chosen level and clipped to the stage range, generous timing).
- **Generator** (`generate.ts`):
  - **Students:** scope always comes from `resolveStudentScope`, and chapter/topic ids outside the student's published syllabus are rejected. Only reviewer-approved versions of *objective* types are used (self-serve sets have no marker, and we never invent a score). The result is a LIVE single-attempt test owned by the student: no negative marking, full feedback, options shuffled, versions pinned at creation, reasons stored, the student assigned, and the attempt started. Rate limit: 30 per hour.
  - **Mentors:** the same selector over a published syllabus they choose, written-answer types allowed, producing a DRAFT for the normal builder. Reviewed versions are pinned at creation, so publishing keeps them.
- **Security**: a self-generated test's creator is the student. `loadOwnedAssessment` and `loadAccessibleAttempt` no longer treat that creator as the owning mentor, so students can't publish, reassign or re-configure their own sets through the mentor routes. Self-generated sets are also left out of the mentor/admin assessment lists.
- **Practice mode**: `POST /api/student/attempts/[id]/commit/[mqId]` locks a saved answer, scores it, and returns the key, explanation and worked solution. A conditional update stops a double tap from scoring twice. Autosave refuses locked items, FORMAL tests refuse commits, and written answers can't be "checked". The take payload restores committed items and their feedback after a reload.
- **Results**: self-generated sets auto-publish on submit (no AI insight per practice set). The results API and page now include a question-by-question review (correct / partly / not, marks, explanation, "Why this question"). Practice reports say they're for learning, not an official exam score.
- **Saving reliability**:
  - Each autosave carries a per-question `seq`, and the server ignores a save that isn't newer.
  - The client keeps a localStorage outbox (`lib/client/answerOutbox.ts`, 5 tests): an entry is written before sending, removed only when its seq is acknowledged, replayed on reload, on `online` and every 10 s. 4xx responses are dropped with a message; network errors and 5xx are retried.
  - The header shows Saved / Saving… / "N not saved yet". Submit flushes the outbox first.
  - Clear Response now really clears the saved answer (it used to fail validation).
  - Server-side: a 15 s grace for autosaves that arrive just after the deadline, and an atomic submit claim (`submittedAt` IS NULL), so a button press and the timer can't double-submit.
- **UI**:
  - `/student/practice` (subject → Practice / Chapter test / Full syllabus, with chapter and topic picks showing how many questions are ready, and difficulty; Classes 3–5 get simpler copy and no full-syllabus option). "Practice" is added to the student nav (appended, so the bottom-nav indices are unchanged).
  - Player: a "Check answer" button with a feedback panel in practice mode, the timer hidden for practice, Finish instead of Submit, and a "See my report" link after self-generated sets.
  - `/mentor/assessments/generate` ("Generate from syllabus" button on the mentor list).
- **APIs**: `POST /api/student/practice`, `GET /api/student/practice/options` (subjects → chapters → topics with reviewed-question counts; no content), `POST /api/assessments/generate`, and the commit route. Autosave accepts `seq`.
- **Tests**: the full suite passes (283). `tsc` and eslint are clean. On the running dev server, the new APIs return 401 without a session and the pages redirect to login.

Not done / deferred:
- The migration hasn't been run. No generation has been exercised against data: the live bank has 0 reviewed questions, so the generator correctly answers "no reviewed questions yet" for everything.
- EXAM_READINESS (board paper patterns) is Phase 5. DIAGNOSTIC, REMEDIAL and REVISION need mastery (Phase 4). Age-specific player layouts are Phase 6.
- Integration tests against a disposable DB (generation scope enforcement, commit race, stale-seq race, submit claim) are still pending.

**Deployment note (2026-12-02):** `20261202190000_generated_assessments` was applied by the user with `PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1`. A normal `migrate deploy` timed out because Prisma's migrate advisory lock (72707369) had leaked onto a pooled Neon backend after the earlier 3b deploy ran through the `-pooler` URL. Verified: all 9 new columns are present, `migrate status` is up to date, and the 2 existing assessments read as `MENTOR_SET`. **The stale lock is still held**, so the next plain `migrate deploy` will time out the same way until that pooled backend recycles (or is terminated / the compute restarted), unless the lock bypass is used again. Long-term fix: run migrations against the direct (non-pooler) URL.

**Follow-up (2026-12-02):** `prisma7.config.ts` now points the Prisma CLI at the direct Neon endpoint (`DIRECT_DATABASE_URL`, or `DATABASE_URL` minus `-pooler`). The app runtime still uses the pooled URL. Verified with `migrate status`, which now connects to the non-pooler host. This stops new lock leaks. The lock already stuck from 3b is database-wide and still blocks a plain deploy until that pooled backend recycles.


### Phases 4–8 — mastery, advanced assessment, student experience, educator/parent views, hardening (deployed to the DB 2026-12-03; signed-in walkthrough and integration tests pending)

Apply: `npx prisma migrate deploy` (`20261203090000_mastery_and_learning`, additive). The CLI now connects directly to Neon, and the stale advisory lock had cleared by 2026-12-03, so no bypass is needed. Optional afterwards: `npx tsx --tsconfig tsconfig.json scripts/rebuild-mastery.ts` builds mastery/XP from any already-published results (idempotent). Until the migration runs, any server on this code will error on the learning, evaluation and question-bank screens.

**Schema (one migration for phases 4–7):**
- MasteryEvidence, TopicMastery (with level/score/credit/difficulty CHECKs)
- EvaluationQueueReason, EvaluationRevision, ReevaluationRequest(+Status)
- Evaluation.queueReason/rubricScores; AIEvaluation.criteria/confidence/readability
- QuestionVersion.passage/passageTitle
- QuestionBookmark, XpLedger (unique sourceKey), StudentBadge
- Recommendation.authorId (the existing Recommendation↔User relation was named `RecommendationOverrider`; no DB change)
- NotificationType QUESTION_REVIEWED, REEVALUATION_UPDATE

**Phase 4 — mastery & adaptive learning**
- `lib/mastery/compute.ts` (pure, 11 tests). Levels 1–5 are *replayed* from all evidence, day by day (IST days), so recomputing is idempotent and order-independent. The score is weighted by recency (30-day half-life) and difficulty.
  - **Level gates:** L2 needs score ≥ 0.55 over ≥ 4 items. L3 needs ≥ 0.65, 3 correct at difficulty 3+, and ≥ 2 days. L4 needs ≥ 0.75, 2 correct at difficulty 4+, and studied prerequisites ≥ L3. L5 adds a correct answer ≥ 7 days after reaching L4.
  - **Hysteresis:** going down needs 2 consecutive below-gate study days, and drops one level at most.
  - **Revision intervals:** 1/3/7/14/30 days, halved after a shaky last session.
- `lib/mastery/service.ts`: evidence comes only from PUBLISHED results and only from trusted items (answered objective items, or educator-FINALIZED written ones; never AI-only, pending or unanswered). It's keyed by question attempt, so a re-evaluation *replaces* the row.
- `lib/learning/afterPublish.ts` runs evidence → mastery → XP/badges through Next `after()`, so it never blocks a submit. `publishResult` calls it, and so does re-publishing after a re-check.
- `lib/mastery/recommend.ts` (pure): revision due → strengthen weak topics (≥ 3 answers, level ≤ 1 or < 50%) → a diagnostic for subjects with no evidence → level-up practice. Every suggestion carries its reason and a time estimate.
- `lib/mastery/summary.ts` + `GET /api/learning/[studentRef|me]`: access follows the progress-report rule (`lib/learning/access.ts`: self, approved parent, teaching/assigned mentor, `students.read`).
- **Generator:**
  - New kinds: DIAGNOSTIC (every syllabus topic, stage mix, formal), REMEDIAL (weak topics + in-syllabus prerequisites below L3, one level easier, reasons WEAK_TOPIC/PREREQUISITE), REVISION (due topics at mastery level, RETENTION_CHECK) and EXAM_READINESS (full syllabus, formal, prefers PYQs).
  - "Automatic" practice difficulty now aims each topic at the student's own level.
  - The selector takes per-topic targets (level optional, own reason) and `preferPYQ`.
  - Mentors are limited to chapter/full/custom/exam-readiness kinds.
- `scripts/rebuild-mastery.ts`.
- **Deviation:** the diagnostic is a fixed broad form rather than a mid-test adaptive staircase. Adaptivity comes from the mastery-driven sets that follow it.

**Phase 5 — advanced assessment**
- `lib/assessment/ai/rubricGate.ts` (pure, tested): the AI must return per-criterion marks, confidence and readability. The server clamps each criterion, checks the total and checks confidence ≥ 0.75, then queues the item as AI_DRAFT, LOW_CONFIDENCE, UNREADABLE (no marks suggested) or NO_RUBRIC. AI never finalizes.
- Written items with no valid rubric are flagged NO_RUBRIC at submit. The prompt now includes criterion ids.
- `finalizeEvaluation`: optional per-criterion scores, validated against the pinned rubric. A reason is required to change a finalized mark, and every finalize writes an `EvaluationRevision`. After publication, marks change only through an ACCEPTED re-evaluation request; the result is then re-published, mastery recomputed and the student notified.
- Re-evaluation (`lib/assessment/reevaluation.ts`): the student asks (written, teacher-marked items on published results; one active request per item, 3 per test, rate-limited). The mentor accepts (the item reopens, the result goes UNDER_REVIEW while the student keeps the published view) or rejects (an explanation is required). Notifications go both ways.
  - APIs: `/api/student/reevaluation-requests`, `/api/mentor/reevaluations[/id]`.
- Case/passage-based questions: a `passage` + `passageTitle` on the version (editor section, shown above the question in the player, results and marking; part of the duplicate hash). PYQ checkbox plus exam/year in the editor.
- Authors are notified when a reviewer decides (QUESTION_REVIEWED).
- **UI:**
  - The marking screen sorts by queue reason and shows the AI draft per criterion with confidence and readability, a rubric scorer with a running total, a required reason when re-marking, marking history, and re-check banners.
  - `/mentor/assessments/reevaluations`.
  - The student result page has "Ask for a re-check" and shows its status.
- **Deviation:** a passage is shared by giving sibling questions the same text, not through a parent "case" entity with child questions.

**Phase 6 — student experience**
- The player adapts by class group: Classes 3–5 get one large card, a progress bar instead of the palette, browser read-aloud (speechSynthesis, nothing sent anywhere), no timer, and gentler feedback copy. Classes 6–8 get a palette toggle. Classes 9–12 keep the exam palette. The stage comes from the academic profile.
- "Today" card on the student dashboard: continue an in-progress attempt, top 3 evidence-based recommendations with one-tap start, streak and XP.
- `/student/syllabus` explorer: mastery per topic shown by stage (stars only for 3–5, name for 6–8, name + score for 9–12) with one-tap practice per topic.
- `/student/achievements`: XP, streak, badges, how XP is earned, the mastery ladder. No leaderboard by design.
- `/student/bookmarks`: questions saved from published results only, which is what makes showing the key safe. "Save for revision" on result pages.
- Practice centre: Revision / Strengthen / Starting-point check / Exam readiness, with the older-only ones hidden for Classes 3–5.
- **Gamification** (`lib/gamification/*`, idempotent through unique `sourceKey`):
  - XP: +10 for the first correct answer per question version, +20 for a finished set (≥ 3 answers, ≥ 3 s each), +50 per new mastery level, +15 for 5 answers in a day.
  - Badges: first set, 3/7-day streak, level-up, topic Advanced, 50/200 correct.
- Nav: My Syllabus and Achievements are appended to the student nav.

**Phase 7 — educators & parents**
- `components/learning/LearningPanel.tsx`: read-only subjects, going well / needs support, suggested next, recent sets, consistency, and teacher suggestions. Mentors and staff can add a revision suggestion (`POST /api/learning/[id]/recommendations`, which notifies the student).
- On the mentor student page.
- `/parent/learning` (child picker, added to the parent nav).
- `/mentor/gaps` + `GET /api/mentor/gaps`: topics where most of the mentor's students struggle (aggregates only).
- `/admin/question-coverage` + `GET /api/admin/question-coverage`:
  - reviewed-question counts per topic × difficulty (red = 0, grey < 8),
  - in-review and unreviewed counts,
  - questions whose observed difficulty is ≥ 2 levels off (≥ 30 attempts),
  - self-practice completion over 30 days,
  - marking and re-check backlog.
  - Needs curriculum.manage, questions.review or assessments.read.
- **Deferred:** the weekly parent email digest (needs an opt-in setting and a cron job).

**Phase 8 — hardening**
- New tests: mastery (11), rubric gate, recommendations, gamification, quality, and an exhaustive **answer-key leak scan** that fails if any question type's student or hidden-answer payload contains a key field. The suite has 331 tests, all passing. `tsc` and eslint are clean.
- Smoke test on a fresh dev server: every new API returns 401 without a session, every new page redirects to login, and the server logged no errors.
- **Not done, and needs tooling that isn't installed here:**
  - integration tests against a disposable Postgres (scope enforcement, commit/submit races, re-evaluation flow, mastery recompute on re-publish),
  - Playwright tests across screen sizes,
  - load tests.
- Nothing from 3a–8 has been exercised signed in yet.

**Deployment note (2026-12-03):** `20261203090000_mastery_and_learning` applied with a plain `migrate deploy` over the direct endpoint. Verified: 7 tables, 4 CHECKs and the new columns are present, `migrate status` is up to date, and no advisory lock is left. `scripts/rebuild-mastery.ts` ran with 0 students, since no published results exist yet. It must be run with `--conditions=react-server` (the usage line in the script says so).


### Syllabus library: bulk import/export + CBSE 2026-27 starter data — 2026-12-03

- **Format** (`lib/curriculum/syllabusFile.ts`, pure and tested): JSON `{ board, academicYear, syllabi: [{ classLevel, subject, title, notes, chapters: [{ name, topics: [name | { name, conceptKey, objectives, subtopics }] }] }] }`, or a flat CSV (`board,class,subject,academicYear,chapter,topic,subtopic,objective,conceptKey`). Subject aliases (maths, SST, EVS…) are accepted, and duplicate names inside a chapter are renamed with a warning.
- **Import** (`lib/curriculum/syllabusImport.ts`, `POST /api/admin/curriculum/import`, `scripts/import-syllabus.ts`):
  - Dry run first, showing per board/class/subject whether it will create, replace a draft, add a new draft version, or fail.
  - Always writes DRAFTs. It never touches a published or archived syllabus, and refuses to replace a draft that questions, classes or mastery already use.
  - Can create missing core subjects (Science, Hindi, EVS, Economics, Accountancy, Business Studies) as DB-only subjects.
  - Uses one transaction per syllabus with batched inserts.
- **Export** (`GET /api/curriculum/export?format=json|csv`): board → class → subject → chapter → topic → subtopic (+ objectives), in the same format the importer reads. Published only, unless a curriculum manager asks for drafts.
- **UI** (`/admin/curriculum/library`, linked from Curriculum):
  - browse grouped by board → class, each subject expandable to chapters and topics,
  - filters, and CSV/JSON download,
  - an import panel with a dry-run table and a CSV template.
- **Starter data** (`prisma/data/syllabus/cbse-2026-27/`, see its README for sources and gaps): imported 2026-12-03 as **31 DRAFT syllabi, 418 chapters, 1,426 topics**. Science and Hindi were created as subjects.
  - Chapter lists come from third-party listings of the current NCERT books: new books for Classes 3–9, rationalised (2023) books for 10–12.
  - **Topics are drafts written from chapter content** and need checking against the textbooks before publishing.
  - Language books use a suggested skill-topic template.
  - **Not included, because no reliable list was found:** EVS 3–5, English/Hindi 3–4, English 6–9, Hindi 6–10, Social Science Class 9 Part 2. Class 9 Maths chapters 9–14 have descriptive names.
- Tests: 5 new (format, CSV round-trip, every bundled file valid and covering Classes 3–12). The suite is at 336, all passing. `tsc` and eslint are clean. The new routes return 401 without a session.


### Content database copy (DATABASE_URL_Questions) — 2026-12-03

- `scripts/sync-content-db.ts` (`npm run content:sync`, `-- --dry-run` to preview) mirrors the curriculum (boards, academic years, subjects, syllabi, chapters, topics, learning objectives, prerequisites) and the question bank (questions + every version) **one way**, main DB → the database in `DATABASE_URL_Questions`, schema `content` (its own tables, with FKs and indexes).
- The main DB stays the source of truth and the app never reads the copy. One transaction per run; upserts by main-DB id and deletes rows removed upstream; idempotent (re-run verified: no duplicates). Each run is recorded in `content.sync_runs`.
- No users, students, attempts, results, mastery or personal data are copied; question authors aren't identified. The script refuses to run if the two URLs are the same.
- First sync on 2026-12-03 to the Singapore Neon database: 2 boards, 2 years, 10 subjects, 31 syllabi, 425 chapters (incl. 7 legacy), 1,445 topics; 0 questions (bank empty).
- It is a manual sync. Re-run it after publishing syllabi or approving questions, or schedule it as a cron job.
