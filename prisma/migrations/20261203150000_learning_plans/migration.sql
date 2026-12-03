-- CreateTable
CREATE TABLE "LearningPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "bestFor" TEXT,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "basePlanId" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningPlanFee" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "gradeFrom" INTEGER NOT NULL,
    "gradeTo" INTEGER NOT NULL,
    "stageLabel" TEXT,
    "rateMinor" INTEGER NOT NULL,
    "rateMaxMinor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "note" TEXT,

    CONSTRAINT "LearningPlanFee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearningPlan_code_key" ON "LearningPlan"("code");

-- CreateIndex
CREATE INDEX "LearningPlan_isActive_sortOrder_idx" ON "LearningPlan"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "LearningPlanFee_gradeFrom_gradeTo_idx" ON "LearningPlanFee"("gradeFrom", "gradeTo");

-- CreateIndex
CREATE UNIQUE INDEX "LearningPlanFee_planId_gradeFrom_gradeTo_key" ON "LearningPlanFee"("planId", "gradeFrom", "gradeTo");

-- AddForeignKey
ALTER TABLE "LearningPlan" ADD CONSTRAINT "LearningPlan_basePlanId_fkey" FOREIGN KEY ("basePlanId") REFERENCES "LearningPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPlanFee" ADD CONSTRAINT "LearningPlanFee_planId_fkey" FOREIGN KEY ("planId") REFERENCES "LearningPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Hand-written ------------------------------------------------------------
ALTER TABLE "LearningPlanFee" ADD CONSTRAINT "LearningPlanFee_grades_check" CHECK ("gradeFrom" BETWEEN 1 AND 12 AND "gradeTo" BETWEEN "gradeFrom" AND 12);
ALTER TABLE "LearningPlanFee" ADD CONSTRAINT "LearningPlanFee_rate_check" CHECK ("rateMinor" > 0 AND ("rateMaxMinor" IS NULL OR "rateMaxMinor" >= "rateMinor"));

-- Seed: the two plans and class-wise hourly fees from the "RemedialOne Fee
-- Structure and Learning Plans" brochure. Amounts are paise (₹500 = 50000).
-- Idempotent, and editable afterwards at /admin/plans.
INSERT INTO "LearningPlan" ("id", "code", "name", "tagline", "description", "bestFor", "features", "basePlanId", "isFeatured", "isActive", "sortOrder", "updatedAt") VALUES
  ('lp_plan_a', 'plan-a', 'Plan A', 'Personalised Learning',
   'Focused, individual teaching that builds strong concepts, steady practice and exam readiness, one class at a time.',
   'Students who want focused, individual teaching to strengthen concepts and practise regularly.',
   ARRAY['One-to-One Live Tuition Classes', 'Dedicated Teacher', 'Teacher Matching', 'Personalised Concept Explanation', 'Doubt Solving Sessions', 'Regular Practice Assignments', 'Topic-Wise Tests', 'Basic Student Progress Tracking', 'Exam Preparation and Revision Support'],
   NULL, false, true, 1, CURRENT_TIMESTAMP),
  ('lp_plan_a_plus', 'plan-a-plus', 'Plan A+', 'Premium Academic Care',
   'One-to-one teaching combined with planning, monitoring, counselling and regular parent reporting. More than tuition: a complete academic support system.',
   'Students who want structured guidance, close monitoring and counsellor support, with regular updates for parents.',
   ARRAY['Personalised Study Planning', 'Weekly Performance Analysis', 'Additional Practice Tests', 'Mock Examinations', 'Dedicated Academic Counsellor Support', 'Detailed Student Performance Monitoring', 'Weakness Identification & Improvement Planning', 'Exam Preparation Strategy', 'Regular Parent Updates', 'Monthly Parent-Teacher Review'],
   'lp_plan_a', false, true, 2, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "LearningPlanFee" ("id", "planId", "gradeFrom", "gradeTo", "stageLabel", "rateMinor", "rateMaxMinor", "note") VALUES
  ('lpf_a_3_5',      'lp_plan_a',      3,  5,  'Primary',           50000,  NULL,   NULL),
  ('lpf_a_6_8',      'lp_plan_a',      6,  8,  'Middle school',     70000,  NULL,   NULL),
  ('lpf_a_9_10',     'lp_plan_a',      9,  10, 'Secondary',         80000,  NULL,   NULL),
  ('lpf_a_11_12',    'lp_plan_a',      11, 12, 'Senior secondary',  90000,  120000, 'The exact hourly rate within this range is confirmed at counselling.'),
  ('lpf_ap_3_5',     'lp_plan_a_plus', 3,  5,  'Primary',           60000,  NULL,   NULL),
  ('lpf_ap_6_8',     'lp_plan_a_plus', 6,  8,  'Middle school',     84000,  NULL,   NULL),
  ('lpf_ap_9_10',    'lp_plan_a_plus', 9,  10, 'Secondary',         96000,  NULL,   NULL),
  ('lpf_ap_11_12',   'lp_plan_a_plus', 11, 12, 'Senior secondary',  108000, 144000, 'The exact hourly rate within this range is confirmed at counselling.')
ON CONFLICT ("planId", "gradeFrom", "gradeTo") DO NOTHING;
