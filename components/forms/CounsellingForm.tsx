"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { classBands } from "@/lib/content/classes";
import { getAttribution } from "@/lib/analytics/attribution";
import { trackEvent } from "@/lib/analytics/events";
import { toast, toastError } from "@/lib/toast";

type FormValues = {
  parentName: string;
  studentName: string;
  relation: string;
  email: string;
  phone: string;
  classBand: string;
  focusArea: string;
  preferredTime: string;
  message: string;
  consent: boolean;
  // Honeypot — real visitors never see or fill this (see the visually-hidden
  // field below); a filled value marks the submission as a bot.
  website: string;
};

const initialValues: FormValues = {
  parentName: "",
  studentName: "",
  relation: "parent",
  email: "",
  phone: "",
  classBand: "",
  focusArea: "",
  preferredTime: "morning",
  message: "",
  consent: false,
  website: "",
};

type Errors = Partial<Record<keyof FormValues, string>>;

const steps = [
  "Student and contact details",
  "Class and learning details",
] as const;

function validateStep(step: number, values: FormValues): Errors {
  const errors: Errors = {};

  if (step === 0) {
    if (!values.parentName.trim()) errors.parentName = "Please enter a parent or guardian name.";
    if (!values.studentName.trim()) errors.studentName = "Please enter the student's name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      errors.email = "Enter a valid email address.";
    }
    if (!/^[\d+\-()\s]{7,}$/.test(values.phone.trim())) {
      errors.phone = "Enter a valid phone number.";
    }
  }

  if (step === 1) {
    if (!values.classBand) errors.classBand = "Please select a class.";
    if (!values.consent) errors.consent = "Please agree before submitting your request.";
  }

  return errors;
}

export function CounsellingForm() {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isLastStep = step === steps.length - 1;

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const stepErrors = validateStep(step, values);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;

    if (!isLastStep) {
      setStep((current) => current + 1);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/counselling-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, attribution: getAttribution() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? "Something went wrong. Please try again.");
      }
      trackEvent("counselling_booked", { lead_type: "student", placement: "counselling-form", class_level: values.classBand });
      setSubmitted(true);
      toast.success("Counselling request received", { description: "Our team will reach out shortly to schedule your call." });
    } catch (error) {
      toastError(error);
    } finally {
      setSubmitting(false);
    }
  }

  function handleBack() {
    setErrors({});
    setStep((current) => Math.max(0, current - 1));
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-white p-10 text-center">
        <CheckCircle2 className="h-10 w-10 text-lime-ink" aria-hidden />
        <h3 className="text-xl font-semibold text-ink">Counselling request received</h3>
        <p className="max-w-sm text-sm leading-relaxed text-muted">
          Thanks, {values.parentName || values.studentName}. Our team will reach out to{" "}
          {values.email} shortly to schedule a free counselling call for {values.studentName}.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_10px_24px_rgba(15,23,42,0.10)] sm:p-6 lg:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Step {step + 1} of 2</span>
        <div className="flex gap-1.5" aria-label={`Step ${step + 1} of 2`}>
          {[0, 1].map((item) => <span key={item} className={`h-1.5 w-8 rounded-full ${step >= item ? "bg-[#213f91]" : "bg-slate-200"}`} />)}
        </div>
      </div>

      <h3 className="mt-3 text-[21px] font-bold tracking-tight text-slate-900">Book a Free Counselling Call</h3>
      <p className="mt-2 text-[14px] leading-[1.6] text-slate-600">Talk 1:1 with a counsellor about your child&apos;s learning gaps and the right tutor. The call is free.</p>
      <p className="mt-3 text-[13px] font-semibold text-[#213f91]">{steps[step]}</p>

      <form onSubmit={handleNext} className="flex flex-col gap-5" noValidate>
        {/* Honeypot — hidden from real visitors (zero-size + overflow-hidden,
            not display:none, so it still fools bots that skip display:none
            fields specifically), never focusable. A filled value flags the
            submission as spam. absolute + h-0 w-0 keeps it from ever affecting
            page layout or scroll, regardless of what it's nested inside. */}
        <div className="absolute h-0 w-0 overflow-hidden" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={values.website}
            onChange={(event) => update("website", event.target.value)}
          />
        </div>

        {step === 0 ? (
          <>
            <FormField label="Parent / guardian name" htmlFor="parentName" error={errors.parentName}>
              <Input
                id="parentName"
                name="parentName"
                placeholder="e.g. Anita Sharma"
                autoComplete="name"
                value={values.parentName}
                onChange={(event) => update("parentName", event.target.value)}
              />
            </FormField>

            <FormField label="Student's name" htmlFor="studentName" error={errors.studentName}>
              <Input
                id="studentName"
                name="studentName"
                placeholder="e.g. Rohan Sharma"
                value={values.studentName}
                onChange={(event) => update("studentName", event.target.value)}
              />
            </FormField>

            <FormField label="I am the" htmlFor="relation">
              <Select
                id="relation"
                name="relation"
                value={values.relation}
                onChange={(event) => update("relation", event.target.value)}
              >
                <option value="parent">Parent / Guardian</option>
                <option value="student">Student</option>
                <option value="other">Someone else</option>
              </Select>
            </FormField>

            <FormField label="Email address" htmlFor="email" error={errors.email}>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={values.email}
                onChange={(event) => update("email", event.target.value)}
              />
            </FormField>

            <FormField label="Phone number" htmlFor="phone" error={errors.phone}>
              <Input
                id="phone"
                name="phone"
                type="tel"
                placeholder="e.g. +91 98765 43210"
                autoComplete="tel"
                value={values.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </FormField>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <FormField label="Student's class" htmlFor="classBand" error={errors.classBand}>
              <Select
                id="classBand"
                name="classBand"
                value={values.classBand}
                onChange={(event) => update("classBand", event.target.value)}
              >
                <option value="">Select a class</option>
                {classBands.map((band) => (
                  <option key={band.slug} value={band.slug}>
                    {band.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Subject or area you'd like guidance on"
              htmlFor="focusArea"
              hint="e.g. Physics, exam preparation, or communication skills"
            >
              <Input
                id="focusArea"
                name="focusArea"
                placeholder="e.g. Mathematics"
                value={values.focusArea}
                onChange={(event) => update("focusArea", event.target.value)}
              />
            </FormField>

            <FormField label="Best time to call" htmlFor="preferredTime">
              <Select
                id="preferredTime"
                name="preferredTime"
                value={values.preferredTime}
                onChange={(event) => update("preferredTime", event.target.value)}
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </Select>
            </FormField>

            <FormField label="Anything else we should know?" htmlFor="message" hint="Optional">
              <Textarea
                id="message"
                name="message"
                placeholder="Tell us more about the learning gaps or goals you'd like to discuss..."
                value={values.message}
                onChange={(event) => update("message", event.target.value)}
              />
            </FormField>

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[12px] leading-[1.55] text-slate-600">
              <input
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#213f91]"
                type="checkbox"
                checked={values.consent}
                aria-invalid={Boolean(errors.consent)}
                aria-describedby={errors.consent ? "counselling-consent-error" : undefined}
                onChange={(event) => update("consent", event.target.checked)}
              />
              <span>
                I agree to be contacted about this request and have read the{" "}
                <a className="font-semibold text-[#213f91] underline" href="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a>.
              </span>
            </label>
            {errors.consent ? <p id="counselling-consent-error" className="-mt-3 text-xs font-medium text-red-600" role="alert">{errors.consent}</p> : null}
          </>
        ) : null}

        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-2 flex gap-2 border-t border-slate-100 bg-white/95 px-5 pb-5 pt-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6 lg:-mx-7 lg:-mb-7 lg:px-7 lg:pb-7">
          {step > 0 ? (
            <Button type="button" variant="ghost" size="md" onClick={handleBack} className="h-12 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="primary-lime" size="md" className="h-12 flex-1 rounded-xl bg-[#213f91] text-sm font-bold text-white hover:bg-[#193579]" disabled={submitting}>
            {isLastStep ? (submitting ? "Submitting…" : "Book Free Counselling") : "Next"}
            {!isLastStep ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
          </Button>
        </div>
      </form>
    </div>
  );
}
