import Link from "next/link";
import { ShieldCheck, Clock, UserRoundCheck } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { VideoHero } from "@/components/ui/VideoHero";
import { JsonLd } from "@/components/ui/JsonLd";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { CounsellingForm } from "@/components/forms/CounsellingForm";
import { buildMetadata, faqJsonLd, serviceJsonLd } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Free Student Counselling Call",
  description:
    "Talk with the Remedial One team about your child's learning needs. Get free guidance on subjects, learning gaps, 1-to-1 online tuition and choosing a mentor, with no obligation.",
  path: "/book-counselling",
});

const reassurances = [
  { icon: ShieldCheck, label: "Completely free, no obligation" },
  { icon: Clock, label: "Takes less than 2 minutes to request" },
  { icon: UserRoundCheck, label: "A real person calls you back" },
];

const counsellingFaqs = [
  {
    question: "What happens during a free counselling call?",
    answer:
      "A Remedial One team member listens to your concerns, discusses the student's class, subjects and learning needs, and explains relevant next steps. If a 1-to-1 learning plan seems suitable, they can help you explore a subject, plan and mentor. There is no obligation to continue.",
  },
  {
    question: "Is the counselling call really free?",
    answer:
      "Yes. Requesting and having the counselling call is free, and you are not required to buy a service or book tuition afterwards.",
  },
  {
    question: "Who should book the call?",
    answer:
      "Parents or guardians can book to discuss a child's learning needs. Students may also request guidance with a parent or guardian involved where appropriate.",
  },
  {
    question: "What information should I have ready?",
    answer:
      "It helps to know the student's class, school board if relevant, the subject they want help with, and any topics or learning challenges you have noticed. You can still request a call if you are unsure where the difficulty is.",
  },
  {
    question: "Can I ask about a demo class or mentor?",
    answer:
      "Yes. You can ask about available mentors and whether a demo class can be arranged for the student's needs. The team will explain the relevant options during the call.",
  },
  {
    question: "Does the call guarantee a particular result?",
    answer:
      "No. The call is for understanding a student's needs and discussing possible learning support. Progress depends on the student's goals, starting point, participation and learning plan.",
  },
];

export default function BookCounsellingPage() {
  return (
    <>
      <JsonLd
        data={serviceJsonLd({
          name: "Free Counselling Call",
          description:
            "A free call for parents and students to discuss learning gaps, understand how personalized 1-to-1 sessions work, and find the right subject, plan and mentor to start with on Remedial One.",
          path: "/book-counselling",
        })}
      />
      <JsonLd data={faqJsonLd(counsellingFaqs)} />

      <Section className="pb-10 pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Book Counselling", path: "/book-counselling" }]} />
        <div className="mt-6">
          <SectionHeading
            as="h1"
            eyebrow="Free Counselling"
            title="Not sure where to start? Book a free counselling call."
            description="A counsellor will call you, talk through your child's learning gaps and suggest the right subject, plan and mentor to start with. If you'd like to see a session first, they can also arrange a demo class. The call itself is free, with no obligation."
          />
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
          {reassurances.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm font-medium text-muted">
              <item.icon className="h-4 w-4 text-lime-ink" aria-hidden />
              {item.label}
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="surface" className="pt-0">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-start lg:gap-12">
          <VideoHero className="shadow-lift" />
          <CounsellingForm />
        </div>
      </Section>

      <Section>
        <SectionHeading
          eyebrow="Free Student Guidance"
          title="What is a student counselling call?"
          description="A free counselling call is a conversation with the Remedial One team about a student's learning needs. It helps parents understand possible next steps for subject support, learning gaps and 1-to-1 online tuition before deciding whether to proceed."
        />
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              title: "Share what you are noticing",
              description:
                "Tell us the student's class, the subjects they find difficult, and what you have already tried. You do not need to diagnose the learning gap yourself.",
            },
            {
              title: "Discuss suitable support",
              description:
                "Talk through possible subject focus, a learning plan and mentor fit for personalized 1-to-1 sessions.",
            },
            {
              title: "Choose your next step",
              description:
                "Ask questions, explore whether a demo class can be arranged, or take time to decide. The call is free and there is no obligation.",
            },
          ].map((item, index) => (
            <article key={item.title} className="rounded-2xl border border-border bg-white p-6">
              <p className="text-sm font-bold text-lime-ink">0{index + 1}</p>
              <h3 className="mt-3 text-lg font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.description}</p>
            </article>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
          <Link href="/learning-gap-assessment" className="text-sm font-semibold text-ink underline underline-offset-4">
            Learn how student learning gaps are assessed
          </Link>
          <Link href="/one-to-one-tuition" className="text-sm font-semibold text-ink underline underline-offset-4">
            See how 1-to-1 tuition works
          </Link>
          <Link href="/mentors" className="text-sm font-semibold text-ink underline underline-offset-4">
            Browse mentor profiles
          </Link>
        </div>
      </Section>

      <Section tone="surface">
        <SectionHeading eyebrow="FAQ" title="Questions about booking counselling" />
        <div className="mt-8 max-w-3xl">
          <FaqAccordion faqs={counsellingFaqs} />
        </div>
      </Section>
    </>
  );
}
