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

### Phase 3a — Curriculum layer (PARTIAL: backend done, UI not built; migration not yet applied) — 2026-12-02

Done:
- **Schema + migration** `prisma/migrations/20261202090000_curriculum_layer` (generated offline; apply with `npx prisma migrate deploy`, then `npx prisma db seed`). New: Board, AcademicYear, Syllabus, LearningObjective, TopicPrerequisite, Misconception, StudentAcademicProfile, StudentAcademicSubject. Chapter gains `syllabusId?`, Topic gains `parentTopicId?` + `conceptKey?`. Hand-written: classLevel CHECKs, partial unique indexes (legacy chapter names, one ACTIVE syllabus per tuple, one current year).
- **Deviation from §B3:** legacy chapters stay `syllabusId = NULL` instead of moving into a fake "Unassigned" syllabus. An admin can adopt them into a syllabus with the `adoptLegacyChapters` op. `ObjectiveTopicLink` is deferred to 3b, where questions attach to objectives. `conceptKey` covers cross-board mapping for now.
- **lib/curriculum/**: `stage.ts` (presets), `graph.ts` (cycle check, nesting, codes, reorder), `policy.ts` (DRAFT/ACTIVE/ARCHIVED edit rules), `syllabus.ts` (CRUD, publish/archive/clone, tree, op dispatcher), `catalog.ts` (boards, years), `scope.ts` (`resolveStudentScope` + `scopeTopicWhere`, fails closed), `academicProfile.ts` (self / approved parent / staff access), `errors.ts` (503 when the migration isn't deployed).
- **APIs**: `/api/admin/curriculum` (+ `boards`, `years`, `syllabi`, `syllabi/[id]` with `ops|publish|archive|clone`, `topics/search`), all behind `curriculum.manage`. `/api/curriculum/options` and `/api/curriculum/syllabi/[id]` (ACTIVE only for non-managers). `/api/academic-profile/[studentRef|me]`.
- **Permission** `curriculum.manage` (CONTENT_MANAGER; SUPER_ADMIN via all). Needs `prisma db seed`.
- **Existing code touched**: `app/api/subjects/[id]/chapters` now lists and counts legacy chapters only. `app/api/chapters/[id]/topics` POST refuses syllabus chapters. `prisma/seed.ts` uses find-then-create for legacy chapters and seeds CBSE/CISCE plus the 2026-27 and 2027-28 years. `lib/api/respond.ts` maps curriculum errors. `lib/audit/actions.ts` adds curriculum actions.
- **Tests**: `lib/curriculum/__tests__/curriculum.test.ts` (20 tests: stages, cycles, tree, policy, scope, profile validation). `tsc` is clean, and vitest passes (31 tests including the existing assessment tests).

Pending (3a):
- UI: `/admin/curriculum` (syllabus list, boards, years), the `/admin/curriculum/[id]` tree editor, `/student/onboarding/academic` wizard plus a dashboard prompt, and an admin nav entry.
- Integration tests against a disposable DB (publish atomicity, clone, access matrix). None have run, and the migration has not been applied anywhere.
