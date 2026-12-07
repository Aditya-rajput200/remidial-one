"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Globe2, Monitor, Sparkles } from "lucide-react";
import { classBands } from "@/lib/content/classes";
import { getAttribution } from "@/lib/analytics/attribution";
import { trackEvent } from "@/lib/analytics/events";
import { toast, toastError } from "@/lib/toast";

type Values = {
  studentName: string;
  parentName: string;
  email: string;
  phone: string;
  city: string;
  classBand: string;
  board: string;
  school: string;
  subjects: string;
  message: string;
};

const emptyValues: Values = {
  studentName: "", parentName: "", email: "", phone: "", city: "", classBand: "",
  board: "", school: "", subjects: "", message: "",
};

const modes = [
  { id: "india", title: "Live Online (Pan India)", detail: "1:1 live online classes anywhere in India.", icon: Monitor },
  { id: "international", title: "Live Online (Foreign / NRI)", detail: "1:1 live online classes for students outside India.", icon: Globe2 },
] as const;

const labelClass = "mb-1.5 block text-[11px] font-bold uppercase tracking-[0.13em] text-slate-600";
const controlClass = "h-[46px] w-full rounded-[11px] border border-slate-200 bg-white px-3 text-[15px] text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100";

export function BlogDemoForm() {
  const [values, setValues] = useState(emptyValues);
  const [mode, setMode] = useState<string>("");
  const [aiHelp, setAiHelp] = useState(false);
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim());
  const phoneValid = values.phone.replace(/\D/g, "").length >= 7;
  const completenessItems = [
    Boolean(mode), Boolean(values.studentName.trim()), Boolean(values.parentName.trim()), emailValid,
    phoneValid, Boolean(values.classBand), Boolean(values.board), Boolean(values.school.trim()),
    Boolean(values.subjects.trim()), consent,
  ];
  const completeness = Math.round((completenessItems.filter(Boolean).length / completenessItems.length) * 100);
  const progressColor = completeness === 100 ? "#15945b" : completeness >= 50 ? "#d99516" : "#ed4545";

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1) {
      if (!mode || !values.studentName.trim() || !values.parentName.trim() || !emailValid || !phoneValid) {
        setError("Please complete the required fields to continue.");
        return;
      }
      setError("");
      setStep(2);
      return;
    }
    if (!values.classBand || !values.board || !values.school.trim() || !values.subjects.trim() || !consent) {
      setError("Please complete the required fields and consent to continue.");
      return;
    }
    setError("");
    setSubmitting(true);
    const modeName = modes.find((item) => item.id === mode)?.title ?? mode;
    const focusArea = `${values.subjects.trim()} | ${modeName} | ${values.board}`.slice(0, 200);
    const message = [
      `City: ${values.city || "Not provided"}`,
      `School: ${values.school}`,
      `Tutor matching assistance: ${aiHelp ? "Requested" : "Not requested"}`,
      values.message.trim() ? `Message: ${values.message.trim()}` : "",
    ].filter(Boolean).join("\n");
    try {
      const response = await fetch("/api/counselling-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: values.studentName,
          parentName: values.parentName,
          relation: "parent",
          email: values.email,
          phone: `+91 ${values.phone}`,
          classBand: values.classBand,
          focusArea,
          preferredTime: "morning",
          message,
          consent: true,
          attribution: getAttribution(),
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.error ?? "Something went wrong. Please try again.");
      }
      trackEvent("counselling_booked", { lead_type: "student", placement: "blog-demo-form", class_level: values.classBand });
      setSubmitted(true);
      toast.success("Demo request received", { description: "Our team will reach out shortly to schedule your demo." });
    } catch (cause) {
      toastError(cause);
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-[0_10px_24px_rgba(15,23,42,0.08)]">
        <CheckCircle2 className="h-9 w-9 text-emerald-500" aria-hidden />
        <h3 className="text-lg font-semibold text-slate-900">Demo request received</h3>
        <p className="text-sm leading-relaxed text-slate-500">Thanks, {values.parentName}. Our team will contact you soon.</p>
      </div>
    );
  }

  return (
    <form id="blog-demo-form" onSubmit={submit} className="max-h-[calc(100dvh-2rem)] scroll-mt-4 overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_10px_24px_rgba(15,23,42,0.10)] sm:p-6 lg:max-h-none lg:min-h-0 lg:flex-1 lg:p-7" noValidate>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Step {step} of 2</span>
        <div className="flex gap-1.5" aria-label={`Step ${step} of 2`}>
          {[1, 2].map((item) => <span key={item} className={`h-1.5 w-8 rounded-full ${step >= item ? "bg-[#213f91]" : "bg-slate-200"}`} />)}
        </div>
      </div>
      <h3 className="mt-3 text-[21px] font-bold tracking-tight text-slate-900">Book a Free Counselling Call</h3>
      <p className="mt-2 text-[14px] leading-[1.6] text-slate-600">Talk 1:1 with a counsellor about your child&apos;s learning gaps and the right tutor. The call is free.</p>
      <p className="mt-3 text-[13px] font-semibold text-[#213f91]">{step === 1 ? "Student and contact details" : "Class and learning details"}</p>

      <div className="mt-4 rounded-xl border p-3.5 transition-colors duration-500" style={{ borderColor: `${progressColor}55`, backgroundColor: completeness === 100 ? "#ecfdf4" : `${progressColor}0d` }}>
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors duration-500" style={{ color: progressColor }}>
          <span>Data completeness</span><span>{completeness}% · confidence: {completeness === 100 ? "high" : completeness >= 50 ? "medium" : "low"}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80"><div className="h-full rounded-full transition-[width,background-color] duration-500" style={{ width: `${completeness}%`, backgroundColor: progressColor }} /></div>
        <p className="mt-1.5 text-[11px] transition-colors duration-500" style={{ color: progressColor }}>{completeness === 100 ? "Great! Your tutor match profile is complete." : "Add a few more details to improve tutor matching accuracy."}</p>
      </div>

      {step === 1 ? <>
      <fieldset className="mt-4">
        <legend className={labelClass}>Tuition mode <span className="text-red-500">*</span></legend>
        <div className="grid grid-cols-2 gap-2">
          {modes.map(({ id, title, detail, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`min-h-[112px] rounded-xl border p-3 text-left transition ${mode === id ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200" : "border-slate-200 hover:border-blue-300"}`}
            >
              <span className="flex items-start gap-1.5 text-[12px] font-bold leading-[1.35] text-slate-700">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />{title}
              </span>
              <span className="mt-2 block text-[11px] leading-[1.45] text-slate-500">{detail}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label><span className={labelClass}>Student name <b className="text-red-500">*</b></span><input className={controlClass} placeholder="Student's full name" autoComplete="given-name" value={values.studentName} onChange={(e) => update("studentName", e.target.value)} /></label>
        <label><span className={labelClass}>Parent name <b className="text-red-500">*</b></span><input className={controlClass} placeholder="Parent's full name" autoComplete="name" value={values.parentName} onChange={(e) => update("parentName", e.target.value)} /></label>
        <label><span className={labelClass}>Email <b className="text-red-500">*</b></span><input className={controlClass} placeholder="you@example.com" type="email" autoComplete="email" value={values.email} onChange={(e) => update("email", e.target.value)} /></label>
        <label><span className={labelClass}>Phone <b className="text-red-500">*</b></span><span className="flex h-[46px] overflow-hidden rounded-[11px] border border-slate-200 focus-within:border-blue-400"><span className="flex items-center border-r border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-600">IN</span><span className="flex items-center px-2 text-[14px] text-slate-700">+91</span><input className="min-w-0 flex-1 bg-white px-1 text-[15px] outline-none" type="tel" autoComplete="tel-national" value={values.phone} onChange={(e) => update("phone", e.target.value)} /></span></label>
      </div>
      </> : <>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label><span className={labelClass}>City</span><input className={controlClass} placeholder="Your city" maxLength={120} value={values.city} onChange={(e) => update("city", e.target.value)} /></label>
        <label><span className={labelClass}>Grade / class <b className="text-red-500">*</b></span><select className={controlClass} value={values.classBand} onChange={(e) => update("classBand", e.target.value)}><option value="">Select grade...</option>{classBands.map((band) => <option key={band.slug} value={band.slug}>{band.name}</option>)}</select></label>
        <label><span className={labelClass}>Board <b className="text-red-500">*</b></span><select className={controlClass} value={values.board} onChange={(e) => update("board", e.target.value)}><option value="">Select board...</option><option>CBSE</option><option>ICSE</option><option>State Board</option><option>IB</option><option>Cambridge</option><option>Other</option></select></label>
        <label><span className={labelClass}>School name <b className="text-red-500">*</b></span><input className={controlClass} placeholder="Student's current school" maxLength={120} value={values.school} onChange={(e) => update("school", e.target.value)} /></label>
      </div>
      <label className="mt-3 block"><span className={labelClass}>Subjects <b className="text-red-500">*</b></span><input className={controlClass} placeholder="e.g. Math, Physics, Chemistry" maxLength={200} value={values.subjects} onChange={(e) => update("subjects", e.target.value)} /></label>
      <label className="mt-3 block"><span className={labelClass}>Message (optional)</span><textarea className="min-h-[82px] w-full resize-y rounded-[11px] border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Preferred schedule, special requests..." maxLength={1500} value={values.message} onChange={(e) => update("message", e.target.value)} /></label>

      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
        <button type="button" aria-expanded={aiHelp} onClick={() => setAiHelp((current) => !current)} className="flex w-full items-center gap-2 text-left">
          <Sparkles className="h-4 w-4 text-emerald-700" aria-hidden />
          <span className="text-[12px] font-semibold text-emerald-900">Help AI find your perfect tutor</span>
          <span className="ml-auto rounded border border-emerald-300 bg-emerald-100 px-1.5 py-1 text-[9px] font-bold uppercase tracking-wide text-emerald-800">Optional</span>
          <span className="text-[12px] text-emerald-700">{aiHelp ? "Hide" : "Show"}</span>
        </button>
        {aiHelp ? <p className="mt-2 pl-6 text-[12px] leading-relaxed text-emerald-800">We’ll use the grade, board, subjects, and preferences above to help our team find a suitable tutor.</p> : null}
      </div>

      <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-[1.55] text-slate-600">
        <input className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-blue-800" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>I agree to be contacted about this request and have read the <a className="font-semibold text-blue-800 underline" href="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a>. I understand all communication and payments must flow only through Remedial One.</span>
      </label>
      </>}

      {error ? <p className="mt-2 text-xs font-medium text-red-600" role="alert">{error}</p> : null}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-4 flex gap-2 border-t border-slate-100 bg-white/95 px-5 pb-5 pt-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6 lg:-mx-7 lg:-mb-7 lg:px-7 lg:pb-7">
        {step === 2 ? <button type="button" onClick={() => { setError(""); setStep(1); }} className="h-12 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Back</button> : null}
        <button type="submit" disabled={submitting} className="h-12 flex-1 rounded-xl bg-[#213f91] px-4 text-[14px] font-bold text-white transition hover:bg-[#193579] disabled:opacity-60">
          {submitting ? "Booking your call…" : step === 1 ? "Continue" : "Book Free Counselling Call"}
        </button>
      </div>
    </form>
  );
}
