"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CalendarHeart,
  Check,
  CheckCircle2,
  Sparkles,
  Loader2,
  Pencil,
  Rocket,
  ShieldCheck,
  Star,
  Sun,
  Sunrise,
  Sunset,
  GraduationCap,
  FlaskConical,
  Shapes,
  Blocks,
  PhoneCall,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { toast, toastError } from "@/lib/toast";
import type { EnrollmentBootstrap, EnrollmentPlan } from "@/lib/enrollment/config";
import { formatMinorAmount } from "@/lib/demo-bookings/pricing";

// ---------------------------------------------------------------------------
// Types & helpers
// ---------------------------------------------------------------------------

type Form = {
  classGroup: string;
  planCode: string | null;
  studentClass: number | null;
  board: string;
  boardOther: string;
  subjects: string[];
  academicPerformance: string;
  learningChallenges: string;
  academicGoals: string;
  classesPerWeek: number | null;
  preferredDays: string[];
  preferredTimeBands: string[];
  learningMode: "ONLINE" | "OFFLINE";
  studentName: string;
  studentDob: string;
  school: string;
  parentName: string;
  phone: string;
  whatsappSame: boolean;
  whatsapp: string;
  email: string;
  city: string;
  state: string;
  demoNote: string;
  consent: boolean;
};

const EMPTY: Form = {
  classGroup: "",
  planCode: null,
  studentClass: null,
  board: "",
  boardOther: "",
  subjects: [],
  academicPerformance: "",
  learningChallenges: "",
  academicGoals: "",
  classesPerWeek: null,
  preferredDays: [],
  preferredTimeBands: [],
  learningMode: "ONLINE",
  studentName: "",
  studentDob: "",
  school: "",
  parentName: "",
  phone: "",
  whatsappSame: true,
  whatsapp: "",
  email: "",
  city: "",
  state: "",
  demoNote: "",
  consent: false,
};

const DRAFT_KEY = "r1_enroll_draft_v1";

const STEPS = [
  { key: "class", label: "Class" },
  { key: "plan", label: "Plan" },
  { key: "academics", label: "Academics" },
  { key: "weekly", label: "Weekly" },
  { key: "details", label: "Details" },
  { key: "review", label: "Review" },
] as const;

const GROUP_STYLE: { icon: LucideIcon; tint: string; ring: string }[] = [
  { icon: Blocks, tint: "from-[#fff7d6] to-[#ffeaa8]", ring: "text-[#b07d00]" },
  { icon: Shapes, tint: "from-[#e2f7d8] to-[#c8efb4]", ring: "text-lime-deep" },
  { icon: FlaskConical, tint: "from-[#dff3ff] to-[#bfe5ff]", ring: "text-[#1d6fa5]" },
  { icon: GraduationCap, tint: "from-[#f1e6ff] to-[#dfc9ff]", ring: "text-[#6b3fb3]" },
  { icon: Rocket, tint: "from-[#ffe5dc] to-[#ffcbb8]", ring: "text-[#b4441d]" },
];

const BAND_ICON: Record<string, LucideIcon> = { MORNING: Sunrise, AFTERNOON: Sun, EVENING: Sunset };

const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
  "Ladakh", "Lakshadweep", "Puducherry",
];

const money = (minor: number, currency = "INR") => formatMinorAmount(minor, currency);

function rate(plan: EnrollmentPlan): string | null {
  if (plan.rateMinor == null) return null;
  const low = money(plan.rateMinor, plan.currency);
  return plan.rateMaxMinor && plan.rateMaxMinor !== plan.rateMinor ? `${low}–${money(plan.rateMaxMinor, plan.currency)}` : low;
}

function phoneOk(v: string) {
  return /^\+?[\d\s()-]{7,20}$/.test(v.trim()) && v.replace(/\D/g, "").length >= 10;
}

function emailOk(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

type Errors = Partial<Record<keyof Form, string>>;

// ---------------------------------------------------------------------------
// Small UI pieces
// ---------------------------------------------------------------------------

/** Re-keyed per step, so the entrance animation replays on every step change. */
function StepFade({ children }: { children: ReactNode }) {
  return (
    <div className="motion-safe:animate-[r1-step-in_320ms_ease-out]">
      <style>{`@keyframes r1-step-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
      {children}
    </div>
  );
}

function readDraft(): { form: Form; step: number } {
  if (typeof window === "undefined") return { form: EMPTY, step: 0 };
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return { form: EMPTY, step: 0 };
    const saved = JSON.parse(raw) as { form?: Partial<Form>; step?: number };
    return {
      form: { ...EMPTY, ...(saved.form ?? {}), consent: false },
      step: typeof saved.step === "number" ? Math.min(Math.max(saved.step, 0), STEPS.length - 1) : 0,
    };
  } catch {
    return { form: EMPTY, step: 0 }; // private mode / blocked storage
  }
}

function Chip({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2",
        active ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/40",
        className,
      )}
    >
      {active ? <Check className="h-4 w-4 text-lime-ink" aria-hidden /> : null}
      {children}
    </button>
  );
}

function FieldLabel({ htmlFor, children, optional }: { htmlFor?: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">
      {children}
      {optional ? <span className="ml-1 font-normal text-muted">(optional)</span> : null}
    </label>
  );
}

function FieldError({ msg, id }: { msg?: string; id?: string }) {
  if (!msg) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-error">
      {msg}
    </p>
  );
}

const inputCls =
  "h-12 w-full rounded-2xl border border-border bg-white px-4 text-[15px] text-ink placeholder:text-muted-2 transition focus:border-ink/50 focus:outline-none focus:ring-2 focus:ring-lime/30";

function Question({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-bold text-ink">{title}</legend>
      {hint ? <p className="-mt-1 text-sm text-muted">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Wizard
// ---------------------------------------------------------------------------

type Submitted = {
  leadNumber: string;
  demo?: { bookingNumber: number; statusUrl: string; feeMinor: number; currency: string; explanation: string; payUrl: string | null; paymentError?: string };
  demoError?: string;
  bookedDemo: boolean;
};

export function EnrollmentWizard({ source, sourceDetail }: { source: "qr" | "web" | "direct"; sourceDetail: string | null }) {
  const [boot, setBoot] = useState<EnrollmentBootstrap | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The draft is only read on the client; nothing that depends on it renders
  // until the options have loaded, so server and client markup still match.
  const [draft] = useState(readDraft);
  const [step, setStep] = useState(draft.step);
  const [form, setForm] = useState<Form>(draft.form);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<null | "demo" | "submit">(null);
  const [done, setDone] = useState<Submitted | null>(null);
  const [compare, setCompare] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    fetch("/api/enroll/options", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json() as Promise<EnrollmentBootstrap>;
      })
      .then((b) => setBoot(b))
      .catch(() => setLoadError("We couldn't load the enrollment form. Check your connection and try again."));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (done) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, step }));
    } catch {
      /* ignore */
    }
  }, [form, step, done]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };
  const toggle = (key: "subjects" | "preferredDays" | "preferredTimeBands", value: string) =>
    set(key, form[key].includes(value) ? form[key].filter((v) => v !== value) : [...form[key], value]);

  const options = boot?.options;
  const group = options?.classGroups.find((g) => g.key === form.classGroup) ?? null;
  const plans = useMemo(() => (boot && form.classGroup ? (boot.plansByGroup[form.classGroup] ?? []) : []), [boot, form.classGroup]);
  const plan = plans.find((p) => p.code === form.planCode) ?? null;
  const planCode = plan?.code ?? null;
  const demo = boot?.demo;

  // A class or plan picked for a different group doesn't carry over (the
  // group click resets them; this also covers a restored draft).
  const studentClass =
    group && group.gradeFrom === group.gradeTo
      ? group.gradeFrom
      : group && form.studentClass != null && form.studentClass >= group.gradeFrom && form.studentClass <= group.gradeTo
        ? form.studentClass
        : null;

  function validate(i: number): Errors {
    const e: Errors = {};
    if (i === 0 && !form.classGroup) e.classGroup = "Choose your child's class group to continue.";
    if (i === 2) {
      if (studentClass == null) e.studentClass = "Choose the exact class.";
      if (!form.board) e.board = "Choose a board.";
      if (form.board.toLowerCase() === "other" && !form.boardOther.trim()) e.boardOther = "Tell us which board.";
      if (form.subjects.length === 0) e.subjects = "Choose at least one subject.";
    }
    if (i === 3) {
      if (form.classesPerWeek == null) e.classesPerWeek = "Choose how many classes a week.";
      if (form.preferredDays.length === 0) e.preferredDays = "Pick at least one day.";
      if (form.preferredTimeBands.length === 0) e.preferredTimeBands = "Pick a time of day.";
    }
    if (i === 4) {
      if (form.studentName.trim().length < 2) e.studentName = "Enter the student's full name.";
      if (!form.studentDob) e.studentDob = "Enter the date of birth.";
      if (form.parentName.trim().length < 2) e.parentName = "Enter the parent's full name.";
      if (!phoneOk(form.phone)) e.phone = "Enter a valid 10-digit mobile number.";
      if (!form.whatsappSame && form.whatsapp && !phoneOk(form.whatsapp)) e.whatsapp = "Enter a valid WhatsApp number.";
      if (!emailOk(form.email)) e.email = "Enter a valid email address.";
      if (form.city.trim().length < 2) e.city = "Enter your city.";
      if (form.state.trim().length < 2) e.state = "Enter your state.";
    }
    if (i === 5 && !form.consent) e.consent = "Please agree so our team can contact you.";
    return e;
  }

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  function go(next: number) {
    if (next > step) {
      for (let i = step; i < next; i++) {
        const e = validate(i);
        if (Object.keys(e).length) {
          setErrors(e);
          setStep(i);
          toast.error(Object.values(e)[0]!);
          return;
        }
      }
    }
    setErrors({});
    setStep(next);
    scrollTop();
  }

  async function submit(bookDemo: boolean) {
    for (let i = 0; i < STEPS.length; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        toast.error(Object.values(e)[0]!);
        return;
      }
    }
    setBusy(bookDemo ? "demo" : "submit");
    try {
      const res = await fetch("/api/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classGroup: form.classGroup,
          planCode,
          studentClass,
          board: form.board,
          boardOther: form.boardOther || null,
          subjects: form.subjects,
          academicPerformance: form.academicPerformance || null,
          learningChallenges: form.learningChallenges || null,
          academicGoals: form.academicGoals || null,
          classesPerWeek: form.classesPerWeek,
          preferredDays: form.preferredDays,
          preferredTimeBands: form.preferredTimeBands,
          learningMode: form.learningMode,
          studentName: form.studentName,
          studentDob: form.studentDob,
          school: form.school || null,
          parentName: form.parentName,
          phone: form.phone,
          whatsapp: form.whatsappSame ? form.phone : form.whatsapp || null,
          email: form.email,
          city: form.city,
          state: form.state,
          source,
          sourceDetail,
          bookDemo,
          demoNote: form.demoNote || null,
          consent: true,
          website: "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issue = (data as { issues?: { message: string }[] }).issues?.[0]?.message;
        throw new Error(issue || (data as { error?: string }).error || "We couldn't submit the form. Please try again.");
      }
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      setDone({ ...(data as Omit<Submitted, "bookedDemo">), bookedDemo: bookDemo });
      scrollTop();
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  }

  // --- Loading / error ------------------------------------------------------
  if (loadError) {
    return (
      <div className="rounded-3xl border border-border bg-white p-8 text-center">
        <p className="text-sm text-muted">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError(null);
            load();
          }}
          className="mt-4 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white">
          Try again
        </button>
      </div>
    );
  }
  if (!boot || !options || !demo) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading the enrollment form">
        <div className="h-3 w-full animate-pulse rounded-full bg-surface-alt" />
        <div className="grid gap-3 lg:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-3xl bg-surface-alt" />
          ))}
        </div>
      </div>
    );
  }

  if (done) return <SuccessScreen done={done} studentName={form.studentName || "your child"} />;

  const demoPrice = demo.active
    ? demo.initialFeeMinor > 0
      ? `${money(demo.initialFeeMinor, demo.currency)}${demo.includedDemos > 1 ? ` for ${demo.includedDemos} demos` : ""}`
      : "Free demo"
    : null;

  // --- Steps ----------------------------------------------------------------
  const current = STEPS[step];
  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div ref={topRef} className="scroll-mt-6">
      {/* Progress */}
      <nav aria-label="Enrollment progress" className="mb-6">
        <div className="flex items-center justify-between text-xs font-semibold text-muted">
          <span>
            Step {step + 1} of {STEPS.length} · <span className="text-ink">{current.label}</span>
          </span>
          <span>{progress}%</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-alt" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand-gradient transition-all duration-500 ease-out" style={{ width: `${progress}%` }} />
        </div>
        <ol className="mt-3 hidden gap-2 sm:flex">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex-1">
              <button
                type="button"
                onClick={() => (i < step ? go(i) : undefined)}
                disabled={i >= step}
                className={cn(
                  "w-full rounded-full px-2 py-1.5 text-xs font-semibold transition",
                  i === step ? "bg-ink text-white" : i < step ? "bg-lime-soft text-lime-deep hover:bg-lime-soft/70" : "bg-surface text-muted-2",
                )}
                aria-current={i === step ? "step" : undefined}
              >
                {i < step ? "✓ " : ""}
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="rounded-[28px] border border-border bg-white p-5 shadow-lift sm:p-8">
        <StepFade key={current.key}>
          {current.key === "class" && (
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Which class does your child study in?</h2>
              <p className="mt-1 text-sm text-muted">Pick a group — we&apos;ll show the plans made for it.</p>
              <div className="mt-6 grid gap-3 lg:grid-cols-3" role="radiogroup" aria-label="Class group">
                {options.classGroups.map((g, i) => {
                  const style = GROUP_STYLE[i % GROUP_STYLE.length];
                  const Icon = style.icon;
                  const active = form.classGroup === g.key;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setForm((f) =>
                          f.classGroup === g.key
                            ? f
                            : { ...f, classGroup: g.key, planCode: null, studentClass: g.gradeFrom === g.gradeTo ? g.gradeFrom : null },
                        );
                        setErrors((e) => ({ ...e, classGroup: undefined }));
                        // Direct step change: go() would validate against the
                        // pre-click state captured in this closure.
                        setTimeout(() => {
                          setErrors({});
                          setStep(1);
                          scrollTop();
                        }, 180);
                      }}
                      className={cn(
                        "group relative flex items-center gap-4 overflow-hidden rounded-3xl border-2 bg-gradient-to-br p-4 text-left transition lg:flex-col lg:items-start lg:p-5",
                        style.tint,
                        active ? "border-ink shadow-lift" : "border-transparent hover:-translate-y-0.5 hover:shadow-lift",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
                      )}
                    >
                      <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/80 shadow-sm", style.ring)}>
                        <Icon className="h-7 w-7" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-lg font-extrabold text-ink">{g.label}</span>
                        <span className="block text-sm text-ink/70">{g.blurb}</span>
                      </span>
                      {active ? (
                        <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-ink text-lime-ink">
                          <Check className="h-4 w-4" aria-hidden />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <FieldError msg={errors.classGroup} />
            </div>
          )}

          {current.key === "plan" && group && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-lime-deep">Recommended for {group.label}</p>
                  <h2 className="mt-1 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Choose a learning plan</h2>
                  <p className="mt-1 text-sm text-muted">One-to-one live classes with a dedicated teacher. Prices are per teaching hour.</p>
                </div>
                {plans.length > 1 ? (
                  <button type="button" onClick={() => setCompare((c) => !c)} className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-ink hover:border-ink/40">
                    {compare ? "Hide comparison" : "Compare plans"}
                  </button>
                ) : null}
              </div>

              {plans.length === 0 ? (
                <div className="mt-6 rounded-3xl bg-lime-soft p-6">
                  <p className="font-bold text-ink">Our counsellor will recommend the right plan</p>
                  <p className="mt-1 text-sm text-ink/70">
                    Plans for {group.label} are tailored on a short call. Continue — it only takes a minute more.
                  </p>
                </div>
              ) : compare ? (
                <PlanCompare plans={plans} />
              ) : (
                <div className={cn("mt-6 grid gap-4", plans.length > 1 && "lg:grid-cols-2")} role="radiogroup" aria-label="Learning plan">
                  {plans.map((p) => {
                    const active = form.planCode === p.code;
                    const r = rate(p);
                    return (
                      <button
                        key={p.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => set("planCode", active ? null : p.code)}
                        className={cn(
                          "relative flex flex-col rounded-3xl border-2 p-5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
                          active ? "border-ink bg-ink text-white shadow-lift" : "border-border bg-white hover:border-ink/40",
                        )}
                      >
                        {p.isFeatured ? (
                          <span className={cn("mb-3 inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-xs font-bold", active ? "bg-lime-ink text-ink" : "bg-lime-soft text-lime-deep")}>
                            <Star className="h-3.5 w-3.5" aria-hidden /> Most chosen
                          </span>
                        ) : null}
                        <span className="text-2xl font-extrabold">{p.name}</span>
                        <span className={cn("text-sm font-semibold", active ? "text-lime-ink" : "text-lime-deep")}>{p.tagline}</span>
                        <span className="mt-4 flex items-baseline gap-1">
                          {r ? (
                            <>
                              <span className="text-3xl font-extrabold">{r}</span>
                              <span className={cn("text-sm", active ? "text-white/70" : "text-muted")}>/ hour</span>
                            </>
                          ) : (
                            <span className="text-base font-bold">Price confirmed at counselling</span>
                          )}
                        </span>
                        {p.feeNote ? <span className={cn("mt-1 text-xs", active ? "text-white/70" : "text-muted")}>{p.feeNote}</span> : null}
                        <span className={cn("mt-3 text-sm", active ? "text-white/80" : "text-muted")}>{p.bestFor ?? p.description}</span>
                        <ul className="mt-4 space-y-2 text-sm">
                          {p.basePlan ? (
                            <li className="flex gap-2 font-semibold">
                              <Sparkles className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-lime-ink" : "text-lime-deep")} aria-hidden />
                              Everything in {p.basePlan.name}, plus:
                            </li>
                          ) : null}
                          {p.features.slice(0, 7).map((f) => (
                            <li key={f} className="flex gap-2">
                              <Check className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-lime-ink" : "text-lime-deep")} aria-hidden />
                              {f}
                            </li>
                          ))}
                          {p.features.length > 7 ? <li className={cn("pl-6 text-xs", active ? "text-white/70" : "text-muted")}>+ {p.features.length - 7} more</li> : null}
                        </ul>
                        <span className={cn("mt-5 inline-flex h-11 items-center justify-center rounded-full text-sm font-bold", active ? "bg-lime-ink text-ink" : "bg-surface text-ink")}>
                          {active ? "Selected" : `Choose ${p.name}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {demoPrice ? (
                <div className="mt-6 flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3">
                    <CalendarHeart className="mt-0.5 h-6 w-6 shrink-0 text-lime-ink" aria-hidden />
                    <div>
                      <p className="font-bold">Not sure yet? Try a demo class first.</p>
                      <p className="text-sm text-white/70">{demo.summary}</p>
                    </div>
                  </div>
                  <span className="w-fit rounded-full bg-lime-ink px-4 py-2 text-sm font-extrabold text-ink">{demoPrice}</span>
                </div>
              ) : null}
              <p className="mt-3 text-xs text-muted">You can skip choosing a plan — your counsellor can recommend one.</p>
            </div>
          )}

          {current.key === "academics" && group && (
            <div className="space-y-7">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Tell us about their studies</h2>
                <p className="mt-1 text-sm text-muted">This helps us match the right teacher.</p>
              </div>
              {group.gradeFrom !== group.gradeTo ? (
                <Question title="Which class exactly?">
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: group.gradeTo - group.gradeFrom + 1 }, (_, i) => group.gradeFrom + i).map((c) => (
                      <Chip key={c} active={studentClass === c} onClick={() => set("studentClass", c)}>
                        Class {c}
                      </Chip>
                    ))}
                  </div>
                  <FieldError msg={errors.studentClass} />
                </Question>
              ) : null}
              <Question title="Board">
                <div className="flex flex-wrap gap-2">
                  {options.boards.map((b) => (
                    <Chip key={b} active={form.board === b} onClick={() => set("board", b)}>
                      {b}
                    </Chip>
                  ))}
                </div>
                {form.board.toLowerCase() === "other" ? (
                  <div className="max-w-sm">
                    <input aria-label="Which board?" className={inputCls} placeholder="Which board?" value={form.boardOther} onChange={(e) => set("boardOther", e.target.value)} />
                    <FieldError msg={errors.boardOther} />
                  </div>
                ) : null}
                <FieldError msg={errors.board} />
              </Question>
              <Question title="Subjects needed" hint="Choose all that apply.">
                <div className="flex flex-wrap gap-2">
                  {options.subjects.map((s) => (
                    <Chip key={s} active={form.subjects.includes(s)} onClick={() => toggle("subjects", s)}>
                      {s}
                    </Chip>
                  ))}
                </div>
                <FieldError msg={errors.subjects} />
              </Question>
              <Question title="How are they doing right now?" hint="Optional — an honest picture helps.">
                <div className="flex flex-wrap gap-2">
                  {options.performanceLevels.map((p) => (
                    <Chip key={p} active={form.academicPerformance === p} onClick={() => set("academicPerformance", form.academicPerformance === p ? "" : p)}>
                      {p}
                    </Chip>
                  ))}
                </div>
              </Question>
              <div className="grid gap-5 lg:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="challenges" optional>
                    Learning challenges
                  </FieldLabel>
                  <textarea
                    id="challenges"
                    rows={3}
                    maxLength={1000}
                    className={cn(inputCls, "h-auto py-3")}
                    placeholder="e.g. finds fractions hard, loses focus in long sessions"
                    value={form.learningChallenges}
                    onChange={(e) => set("learningChallenges", e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="goals" optional>
                    Academic goals
                  </FieldLabel>
                  <textarea
                    id="goals"
                    rows={3}
                    maxLength={1000}
                    className={cn(inputCls, "h-auto py-3")}
                    placeholder="e.g. 85%+ in boards, build confidence in maths"
                    value={form.academicGoals}
                    onChange={(e) => set("academicGoals", e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {current.key === "weekly" && (
            <div className="space-y-7">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Plan the week</h2>
                <p className="mt-1 text-sm text-muted">We&apos;ll find a teacher who fits your routine.</p>
              </div>
              <Question title="Classes per week">
                <div className="flex flex-wrap gap-2">
                  {options.classesPerWeek.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={form.classesPerWeek === n}
                      onClick={() => set("classesPerWeek", n)}
                      className={cn(
                        "flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 text-lg font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-lime",
                        form.classesPerWeek === n ? "border-ink bg-ink text-lime-ink" : "border-border bg-white text-ink hover:border-ink/40",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <FieldError msg={errors.classesPerWeek} />
              </Question>
              <Question title="Preferred days">
                <div className="flex flex-wrap gap-2">
                  {options.days.map((d) => (
                    <Chip key={d} active={form.preferredDays.includes(d)} onClick={() => toggle("preferredDays", d)} className="min-w-16 justify-center">
                      {d}
                    </Chip>
                  ))}
                </div>
                <FieldError msg={errors.preferredDays} />
              </Question>
              <Question title="Preferred time" hint="Choose one or more.">
                <div className="grid gap-3 sm:grid-cols-3">
                  {options.timeBands.map((b) => {
                    const Icon = BAND_ICON[b.key] ?? Sun;
                    const active = form.preferredTimeBands.includes(b.key);
                    return (
                      <button
                        key={b.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggle("preferredTimeBands", b.key)}
                        className={cn(
                          "flex items-center gap-3 rounded-3xl border-2 p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-lime",
                          active ? "border-ink bg-lime-soft" : "border-border bg-white hover:border-ink/40",
                        )}
                      >
                        <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl", active ? "bg-ink text-lime-ink" : "bg-surface text-ink")}>
                          <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        <span>
                          <span className="block font-bold text-ink">{b.label}</span>
                          <span className="block text-xs text-muted">{b.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <FieldError msg={errors.preferredTimeBands} />
              </Question>
              {options.modes.length > 1 ? (
                <Question title="Mode">
                  <div className="flex flex-wrap gap-2">
                    {options.modes.map((m) => (
                      <Chip key={m} active={form.learningMode === m} onClick={() => set("learningMode", m)}>
                        {m === "ONLINE" ? "Online (live 1-to-1)" : "Offline / home"}
                      </Chip>
                    ))}
                  </div>
                </Question>
              ) : (
                <p className="flex items-center gap-2 rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
                  <BookOpenCheck className="h-4 w-4 text-lime-deep" aria-hidden /> Classes are live, one-to-one and online.
                </p>
              )}
            </div>
          )}

          {current.key === "details" && (
            <div className="space-y-7">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">A few details</h2>
                <p className="mt-1 text-sm text-muted">So our counsellor can reach you. We never share your number.</p>
              </div>
              <section className="rounded-3xl bg-surface p-4 sm:p-5">
                <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-muted">Student</h3>
                <div className="grid gap-4 lg:grid-cols-2">
                  <TextField id="studentName" label="Full name" value={form.studentName} onChange={(v) => set("studentName", v)} error={errors.studentName} autoComplete="off" />
                  <TextField id="studentDob" label="Date of birth" type="date" value={form.studentDob} onChange={(v) => set("studentDob", v)} error={errors.studentDob} max={new Date().toISOString().slice(0, 10)} />
                  <TextField id="school" label="School name" optional value={form.school} onChange={(v) => set("school", v)} />
                  <div>
                    <FieldLabel>Class</FieldLabel>
                    <p className="flex h-12 items-center rounded-2xl border border-dashed border-border px-4 text-sm text-muted">
                      {studentClass ? `Class ${studentClass}` : "Chosen on the Academics step"}
                      {form.board ? ` · ${form.board === "Other" && form.boardOther ? form.boardOther : form.board}` : ""}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-3xl bg-surface p-4 sm:p-5">
                <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-muted">Parent</h3>
                <div className="grid gap-4 lg:grid-cols-2">
                  <TextField id="parentName" label="Full name" value={form.parentName} onChange={(v) => set("parentName", v)} error={errors.parentName} autoComplete="name" />
                  <TextField id="phone" label="Mobile number" type="tel" value={form.phone} onChange={(v) => set("phone", v)} error={errors.phone} autoComplete="tel" placeholder="10-digit mobile" />
                  <div className="lg:col-span-2">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink">
                      <input type="checkbox" className="h-5 w-5 accent-[var(--color-lime)]" checked={form.whatsappSame} onChange={(e) => set("whatsappSame", e.target.checked)} />
                      WhatsApp is on the same number
                    </label>
                  </div>
                  {!form.whatsappSame ? (
                    <TextField id="whatsapp" label="WhatsApp number" type="tel" optional value={form.whatsapp} onChange={(v) => set("whatsapp", v)} error={errors.whatsapp} />
                  ) : null}
                  <TextField id="email" label="Email" type="email" value={form.email} onChange={(v) => set("email", v)} error={errors.email} autoComplete="email" />
                  <TextField id="city" label="City" value={form.city} onChange={(v) => set("city", v)} error={errors.city} autoComplete="address-level2" />
                  <div>
                    <FieldLabel htmlFor="state">State</FieldLabel>
                    <input
                      id="state"
                      list="r1-states"
                      className={inputCls}
                      value={form.state}
                      onChange={(e) => set("state", e.target.value)}
                      autoComplete="address-level1"
                      aria-invalid={Boolean(errors.state)}
                      aria-describedby={errors.state ? "state-err" : undefined}
                    />
                    <datalist id="r1-states">
                      {INDIAN_STATES.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                    <FieldError msg={errors.state} id="state-err" />
                  </div>
                </div>
              </section>
            </div>
          )}

          {current.key === "review" && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Almost there — check everything</h2>
                <p className="mt-1 text-sm text-muted">Tap Edit on any card to change it.</p>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <ReviewCard title="Class & plan" onEdit={() => go(0)}>
                  <ReviewRow label="Class group" value={group?.label} />
                  <ReviewRow label="Plan" value={plan ? `${plan.name}${rate(plan) ? ` · ${rate(plan)}/hour` : ""}` : "Counsellor to recommend"} />
                </ReviewCard>
                <ReviewCard title="Academics" onEdit={() => go(2)}>
                  <ReviewRow label="Class" value={studentClass ? `Class ${studentClass}` : "—"} />
                  <ReviewRow label="Board" value={form.board === "Other" ? form.boardOther || "Other" : form.board} />
                  <ReviewRow label="Subjects" value={form.subjects.join(", ")} />
                  <ReviewRow label="Performance" value={form.academicPerformance || "—"} />
                  {form.learningChallenges ? <ReviewRow label="Challenges" value={form.learningChallenges} /> : null}
                  {form.academicGoals ? <ReviewRow label="Goals" value={form.academicGoals} /> : null}
                </ReviewCard>
                <ReviewCard title="Weekly plan" onEdit={() => go(3)}>
                  <ReviewRow label="Classes" value={form.classesPerWeek ? `${form.classesPerWeek} per week` : "—"} />
                  <ReviewRow label="Days" value={form.preferredDays.join(", ")} />
                  <ReviewRow label="Time" value={form.preferredTimeBands.map((k) => options.timeBands.find((b) => b.key === k)?.label ?? k).join(", ")} />
                  <ReviewRow label="Mode" value={form.learningMode === "ONLINE" ? "Online" : "Offline"} />
                </ReviewCard>
                <ReviewCard title="Student & parent" onEdit={() => go(4)}>
                  <ReviewRow label="Student" value={`${form.studentName}${form.studentDob ? ` · born ${form.studentDob}` : ""}`} />
                  {form.school ? <ReviewRow label="School" value={form.school} /> : null}
                  <ReviewRow label="Parent" value={form.parentName} />
                  <ReviewRow label="Mobile" value={form.phone} />
                  <ReviewRow label="WhatsApp" value={form.whatsappSame ? "Same as mobile" : form.whatsapp || "—"} />
                  <ReviewRow label="Email" value={form.email} />
                  <ReviewRow label="Location" value={`${form.city}, ${form.state}`} />
                </ReviewCard>
              </div>

              {demo.active ? (
                <div className="rounded-3xl border-2 border-lime bg-lime-soft/60 p-4 sm:p-5">
                  <FieldLabel htmlFor="demoNote" optional>
                    Best time to call you about the demo
                  </FieldLabel>
                  <input id="demoNote" className={inputCls} maxLength={300} placeholder="e.g. weekday evenings after 6" value={form.demoNote} onChange={(e) => set("demoNote", e.target.value)} />
                </div>
              ) : null}

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-4 text-sm text-ink">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-lime)]" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} aria-describedby={errors.consent ? "consent-err" : undefined} />
                <span>
                  I agree that Remedial One may contact me by phone, WhatsApp and email about my child&apos;s learning plan, as described in the{" "}
                  <a href="/privacy-policy" className="font-semibold underline" target="_blank" rel="noreferrer">
                    privacy policy
                  </a>
                  .
                </span>
              </label>
              <FieldError msg={errors.consent} id="consent-err" />
            </div>
          )}
        </StepFade>

        {/* Footer actions */}
        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          {step > 0 ? (
            <button type="button" onClick={() => go(step - 1)} className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-ink hover:bg-surface">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back
            </button>
          ) : (
            <span className="flex items-center gap-2 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-lime-deep" aria-hidden /> Takes about 3 minutes. Your progress is saved on this device.
            </span>
          )}
          {current.key !== "review" ? (
            <button
              type="button"
              onClick={() => go(step + 1)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-bold text-white transition hover:bg-ink-soft"
            >
              {current.key === "plan" && !planCode ? "Continue without choosing" : "Continue"} <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void submit(false)}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-ink/20 px-6 text-sm font-bold text-ink transition hover:border-ink/50 disabled:opacity-50"
              >
                {busy === "submit" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <PhoneCall className="h-4 w-4" aria-hidden />}
                Submit &amp; request a call
              </button>
              {demo.active ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void submit(true)}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-gradient px-7 text-sm font-extrabold text-white shadow-lift transition hover:brightness-95 disabled:opacity-50"
                >
                  {busy === "demo" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CalendarHeart className="h-4 w-4" aria-hidden />}
                  Book a Demo{demoPrice ? ` · ${demoPrice}` : ""}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  optional?: boolean;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  max?: string;
}) {
  return (
    <div>
      <FieldLabel htmlFor={props.id} optional={props.optional}>
        {props.label}
      </FieldLabel>
      <input
        id={props.id}
        type={props.type ?? "text"}
        className={cn(inputCls, props.error && "border-error")}
        value={props.value}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete}
        max={props.max}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={Boolean(props.error)}
        aria-describedby={props.error ? `${props.id}-err` : undefined}
      />
      <FieldError msg={props.error} id={`${props.id}-err`} />
    </div>
  );
}

function ReviewCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-border p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-ink">{title}</h3>
        <button type="button" onClick={onEdit} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-bold text-lime-deep hover:bg-lime-soft">
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
        </button>
      </div>
      <dl className="space-y-1.5">{children}</dl>
    </section>
  );
}

function ReviewRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words font-medium text-ink">{value || "—"}</dd>
    </div>
  );
}

function PlanCompare({ plans }: { plans: EnrollmentPlan[] }) {
  // Every feature across the plans, base-plan features first.
  const all = Array.from(new Set(plans.flatMap((p) => [...(p.basePlan?.features ?? []), ...p.features])));
  const has = (p: EnrollmentPlan, f: string) => p.features.includes(f) || Boolean(p.basePlan?.features.includes(f));
  return (
    <div className="mt-6 overflow-x-auto rounded-3xl border border-border">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="bg-surface">
            <th scope="col" className="p-3 text-left font-semibold text-muted">
              Feature
            </th>
            {plans.map((p) => (
              <th key={p.code} scope="col" className="p-3 text-center">
                <span className="block font-extrabold text-ink">{p.name}</span>
                <span className="block text-xs font-semibold text-lime-deep">{rate(p) ? `${rate(p)}/hour` : "On counselling"}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {all.map((f) => (
            <tr key={f} className="border-t border-border">
              <th scope="row" className="p-3 text-left font-medium text-ink">
                {f}
              </th>
              {plans.map((p) => (
                <td key={p.code} className="p-3 text-center">
                  {has(p, f) ? <Check className="mx-auto h-5 w-5 text-lime-deep" aria-label="Included" /> : <span className="text-muted-2" aria-label="Not included">—</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SuccessScreen({ done, studentName }: { done: Submitted; studentName: string }) {
  const d = done.demo;
  // Head to Razorpay's hosted page automatically when a fee is due.
  useEffect(() => {
    if (d?.payUrl) {
      const t = setTimeout(() => window.location.assign(d.payUrl!), 1800);
      return () => clearTimeout(t);
    }
  }, [d?.payUrl]);

  return (
    <div className="rounded-[28px] border border-border bg-white p-6 text-center shadow-lift sm:p-10">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lime-soft">
        <CheckCircle2 className="h-9 w-9 text-lime-deep" aria-hidden />
      </span>
      <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">
        {d?.payUrl ? "One last step — the demo fee" : `Thank you! ${studentName}'s details are in.`}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">Your reference is {done.leadNumber}.</p>

      {d ? (
        <div className="mx-auto mt-6 max-w-md rounded-3xl bg-surface p-5 text-left">
          <p className="text-sm font-bold text-ink">Demo booking DB-{String(d.bookingNumber).padStart(5, "0")}</p>
          <p className="mt-1 text-sm text-muted">{d.explanation}</p>
          {d.payUrl ? (
            <>
              <a href={d.payUrl} className="mt-4 flex h-12 items-center justify-center rounded-full bg-brand-gradient text-sm font-extrabold text-white">
                Pay {money(d.feeMinor, d.currency)} securely
              </a>
              <p className="mt-2 text-center text-xs text-muted">Taking you to our secure payment page (Razorpay)…</p>
            </>
          ) : d.paymentError ? (
            <p className="mt-3 rounded-2xl bg-warning-soft p-3 text-sm text-warning">{d.paymentError}</p>
          ) : (
            <p className="mt-3 rounded-2xl bg-lime-soft p-3 text-sm font-semibold text-lime-deep">Confirmed — no payment needed for this one.</p>
          )}
          <a href={d.statusUrl} className="mt-3 block text-center text-sm font-semibold text-ink underline">
            View your booking status
          </a>
        </div>
      ) : done.demoError ? (
        <p className="mx-auto mt-6 max-w-md rounded-2xl bg-warning-soft p-4 text-sm text-warning">{done.demoError}</p>
      ) : null}

      {!d?.payUrl ? (
        <ol className="mx-auto mt-8 grid max-w-md gap-3 text-left lg:max-w-2xl lg:grid-cols-3">
          {[
            ["We call you", "A counsellor calls within one working day."],
            [done.bookedDemo ? "We schedule the demo" : "Plan recommendation", done.bookedDemo ? "At a time that suits your child." : "Tailored to your goals and budget."],
            ["Classes begin", "With a dedicated, matched teacher."],
          ].map(([t, s], i) => (
            <li key={t} className="rounded-3xl border border-border p-4">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-lime-ink">{i + 1}</span>
              <p className="mt-3 font-bold text-ink">{t}</p>
              <p className="text-sm text-muted">{s}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
