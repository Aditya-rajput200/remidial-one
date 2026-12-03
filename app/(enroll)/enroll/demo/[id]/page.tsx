import { Suspense } from "react";
import { buildMetadata } from "@/lib/seo";
import { Logo } from "@/components/layout/Logo";
import { DemoBookingStatus } from "@/components/enroll/DemoBookingStatus";

export const metadata = buildMetadata({
  title: "Your Demo Booking",
  description: "Track your Remedial One demo booking.",
  path: "/enroll",
  noIndex: true,
});

export default async function DemoBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pb-16 pt-6 sm:pt-10">
      <Logo />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-[28px] bg-white" />}>
        <DemoBookingStatus bookingId={id} />
      </Suspense>
    </div>
  );
}
