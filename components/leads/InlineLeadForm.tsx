"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Lock } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { TrackedWhatsAppLink } from "@/components/leads/TrackedWhatsAppLink";
import { getAttribution } from "@/lib/analytics/attribution";
import { trackEvent } from "@/lib/analytics/events";
import { contextualWhatsappHref } from "@/lib/leads/whatsapp";
import { LEAD_BOARD_OPTIONS, LEAD_CLASS_OPTIONS, LEAD_SUBJECT_OPTIONS } from "@/lib/leads/options";
import { toast, toastError } from "@/lib/toast";

export type InlineLeadFormProps = {
  /** lib/seo/inventory PageFamily — reported with the lead and every event. */
  pageFamily: string;
  defaultClass?: string;
  defaultSubject?: string;
  board?: string;
  /** Learning need this page addresses, e.g. "help catching up". */
  need?: string;
  heading?: string;
  subheading?: string;
};

type Values = { studentName: string; whatsapp: string; board: string; classLevel: string; subject: string; website: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(v: Values): Errors {
  const e: Errors = {};
  if (!v.studentName.trim()) e.studentName = "Please enter a name.";
  if (!/^\+?\d{10,15}$/.test(v.whatsapp.replace(/[\s\-()]/g, ""))) {
    e.whatsapp = "Enter a valid WhatsApp number (10 digits, or with country code).";
  }
  if (!v.board) e.board = "Please choose a board.";
  if (!v.classLevel) e.classLevel = "Please choose a class.";
  if (!v.subject) e.subject = "Please choose a subject.";
  return e;
}

/**
 * The plan's primary student conversion: four fields, inline, no redirect.
 * Sits in the hero of every money page (id="lead-form" is the StickyLeadBar's
 * scroll target). On success it offers the two next steps immediately —
 * continue on WhatsApp, or start the learning-gap assessment.
 */
export function InlineLeadForm({
  pageFamily,
  defaultClass,
  defaultSubject,
  board,
  need,
  heading = "Find your learning gaps — free",
  subheading = "Tell us the class and subject. A counsellor will WhatsApp you to set up a free learning-gap assessment.",
}: InlineLeadFormProps) {
  const [values, setValues] = useState<Values>({
    studentName: "",
    whatsapp: "",
    board: (LEAD_BOARD_OPTIONS as readonly string[]).includes(board ?? "") ? board! : "",
    classLevel: defaultClass ?? "",
    subject: defaultSubject ?? "",
    website: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");
  const idp = `lead-${pageFamily}`;

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setStatus("submitting");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, need, pageFamily, attribution: getAttribution() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? "Something went wrong. Please try again, or message us on WhatsApp.");
      }
      trackEvent("generate_lead", {
        lead_type: "student",
        placement: "inline-form",
        page_family: pageFamily,
        class_level: values.classLevel,
        subject: values.subject,
      });
      setStatus("done");
      toast.success("Request received", { description: "We'll be in touch shortly." });
    } catch (error) {
      toastError(error);
      setStatus("idle");
    }
  }

  const waHref = contextualWhatsappHref({
    studentName: values.studentName || undefined,
    classLevel: values.classLevel || defaultClass,
    subject: values.subject || defaultSubject,
    board: values.board || board,
    need,
    pagePath: typeof window === "undefined" ? undefined : window.location.pathname,
  });

  return (
    <div id="lead-form" className="scroll-mt-24 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
      {status === "done" ? (
        <div className="flex flex-col gap-4" role="status" aria-live="polite">
          <CheckCircle2 className="h-9 w-9 text-lime" aria-hidden />
          <h2 className="text-xl font-semibold text-ink">Thanks, {values.studentName.split(" ")[0]} — request received</h2>
          <p className="text-sm leading-relaxed text-muted">
            A counsellor will message {values.whatsapp} on WhatsApp to set up the free learning-gap assessment for
            {values.board} Class {values.classLevel} {values.subject}. Want to start now?
          </p>
          <div className="flex flex-col gap-2">
            <TrackedWhatsAppLink
              href={waHref}
              placement="inline-form-success"
              pageFamily={pageFamily}
              className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#25D366] px-5 text-[15px] font-semibold text-white transition hover:brightness-95"
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" aria-hidden />
              Continue on WhatsApp
            </TrackedWhatsAppLink>
            <Button
              href="/learning-gap-assessment"
              variant="secondary-outline"
              size="md"
              className="w-full whitespace-nowrap"
              onClick={() => trackEvent("assessment_start", { placement: "inline-form-success", page_family: pageFamily })}
            >
              How the assessment works
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink sm:text-xl">{heading}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">{subheading}</p>
          </div>

          <FormField label="Student or parent name" htmlFor={`${idp}-name`} error={errors.studentName}>
            <Input
              id={`${idp}-name`}
              autoComplete="name"
              value={values.studentName}
              onChange={(e) => update("studentName", e.target.value)}
              aria-invalid={Boolean(errors.studentName)}
              maxLength={120}
            />
          </FormField>

          <FormField label="WhatsApp number" htmlFor={`${idp}-wa`} error={errors.whatsapp}>
            <Input
              id={`${idp}-wa`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="98765 43210"
              value={values.whatsapp}
              onChange={(e) => update("whatsapp", e.target.value)}
              aria-invalid={Boolean(errors.whatsapp)}
              maxLength={20}
            />
          </FormField>

          <FormField label="Board" htmlFor={`${idp}-board`} error={errors.board}>
            <div id={`${idp}-board`} role="radiogroup" aria-label="Board" className="grid grid-cols-2 gap-2">
              {LEAD_BOARD_OPTIONS.map((b) => {
                const active = values.board === b;
                return (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => update("board", b)}
                    className={`h-11 rounded-xl border text-sm font-semibold transition ${
                      active ? "border-lime bg-lime/10 text-ink" : "border-border text-muted hover:border-ink/30 hover:text-ink"
                    }`}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Class" htmlFor={`${idp}-class`} error={errors.classLevel}>
              <Select
                id={`${idp}-class`}
                value={values.classLevel}
                onChange={(e) => update("classLevel", e.target.value)}
                aria-invalid={Boolean(errors.classLevel)}
              >
                <option value="">Select</option>
                {LEAD_CLASS_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Subject" htmlFor={`${idp}-subject`} error={errors.subject}>
              <Select
                id={`${idp}-subject`}
                value={values.subject}
                onChange={(e) => update("subject", e.target.value)}
                aria-invalid={Boolean(errors.subject)}
              >
                <option value="">Select</option>
                {LEAD_SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {/* Honeypot — visually hidden, skipped by keyboard and screen readers. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor={`${idp}-website`}>Website</label>
            <input
              id={`${idp}-website`}
              tabIndex={-1}
              autoComplete="off"
              value={values.website}
              onChange={(e) => update("website", e.target.value)}
            />
          </div>


          <Button type="submit" variant="primary-lime" size="lg" disabled={status === "submitting"} className="w-full">
            {status === "submitting" ? "Sending…" : "Get my free assessment"}
          </Button>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              We use these details only to contact you on WhatsApp about this request — never shared or sold.{" "}
              <Link href="/privacy-policy" className="underline underline-offset-2 hover:text-ink">
                Privacy policy
              </Link>
            </span>
          </p>
        </form>
      )}
    </div>
  );
}
