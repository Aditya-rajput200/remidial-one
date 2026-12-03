import { HeartHandshake, ShieldCheck, Sparkles, UserRoundCheck } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { EnrollmentWizard } from "@/components/enroll/EnrollmentWizard";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Enroll — Find the Right Learning Plan",
  description:
    "Tell us your child's class, subjects and weekly routine. We'll recommend the right one-to-one learning plan and you can book a demo class in minutes.",
  path: "/enroll",
});

/**
 * Permanent enrollment page. The same URL serves the website CTA, the QR
 * code printed on brochures (/enroll?src=qr) and direct links, so a printed
 * QR never expires. `src` only attributes the lead; it changes nothing else.
 */
export default async function EnrollPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = typeof sp.src === "string" ? sp.src : "";
  const source = raw === "qr" ? "qr" : raw === "web" ? "web" : "direct";
  const utm = ["utm_source", "utm_medium", "utm_campaign"]
    .map((k) => (typeof sp[k] === "string" ? `${k}=${(sp[k] as string).slice(0, 60)}` : ""))
    .filter(Boolean)
    .join("&");

  // Phones (most visitors scan the brochure QR) get one narrow column; on a
  // laptop the intro sits in a sticky left rail beside the wizard so the form
  // needs little scrolling. No site header/footer — see app/(enroll)/layout.tsx.
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pb-16 pt-6 sm:pt-10 lg:grid lg:max-w-7xl lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-8 lg:pb-10 lg:pt-8">
      <div className="relative overflow-hidden rounded-[28px] bg-ink px-5 pb-7 pt-5 text-white sm:px-7 lg:sticky lg:top-8">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-lime/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-lime-ink/20 blur-3xl" />
        <div className="relative">
          <div>
            <Logo dark />
          </div>
          <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-lime-ink">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Enrollment
          </p>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2rem]">
            Let&apos;s Find the Right Learning Plan for Your <span className="text-lime-ink">Child!</span>
          </h1>
          <p className="mt-3 text-base text-white/75">
            Six quick steps. Pick a class, see the plans made for it, tell us about the week — and book a demo class if you&apos;d like to try first.
          </p>
          <ul className="mt-5 flex flex-col gap-2 text-sm text-white/80">
            <li className="flex items-center gap-2"><UserRoundCheck className="h-4 w-4 text-lime-ink" aria-hidden /> Dedicated 1-to-1 teacher</li>
            <li className="flex items-center gap-2"><HeartHandshake className="h-4 w-4 text-lime-ink" aria-hidden /> A real counsellor calls you</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-lime-ink" aria-hidden /> Secure payments via Razorpay</li>
          </ul>
        </div>
      </div>
      <EnrollmentWizard source={source} sourceDetail={utm || null} />
    </div>
  );
}
