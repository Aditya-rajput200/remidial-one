import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { formatMinor } from "@/lib/payments/razorpay";

/**
 * Where Razorpay returns the payer after they pay.
 *
 * It reports only what our own records already say. A payment becomes PAID in
 * the webhook and nowhere else — a redirect's query string is attacker
 * controlled, so treating arrival here as proof of payment would be a way to
 * activate a package for free. If the webhook hasn't landed yet this says
 * "confirming", which is the honest state.
 */
export default async function PaymentThanksPage(props: PageProps<"/payments/[id]/thanks">) {
  const { id } = await props.params;

  const payment = await prisma.payment.findUnique({
    where: { id },
    select: {
      status: true,
      amountMinor: true,
      currency: true,
      studentPackage: { select: { name: true, student: { select: { user: { select: { name: true } } } } } },
      invoice: { select: { id: true, number: true } },
    },
  });

  const confirmed = payment?.status === "PAID";

  return (
    <main className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-border bg-white p-8 text-center">
        <h1 className="text-2xl font-semibold text-ink">
          {confirmed ? "Payment confirmed" : payment ? "Confirming your payment" : "Payment not found"}
        </h1>

        {payment ? (
          <>
            <p className="mt-3 text-sm text-muted">
              {formatMinor(payment.amountMinor, payment.currency)}
              {payment.studentPackage ? ` · ${payment.studentPackage.name} for ${payment.studentPackage.student.user.name}` : ""}
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              {confirmed
                ? "The package is active and your counsellor will schedule the classes. Your receipt is on its way by email."
                : "We are waiting on the confirmation from Razorpay, which usually takes a few seconds. You will get an email the moment it arrives, and there is no need to pay again."}
            </p>
            {confirmed && payment.invoice ? (
              <p className="mt-6">
                <Link
                  href={`/payments/receipt/${payment.invoice.id}`}
                  className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white"
                >
                  View receipt {payment.invoice.number}
                </Link>
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">
            We could not find that payment. If you have been charged, reply to the payment email and we will sort it
            out.
          </p>
        )}

        <p className="mt-6 text-sm">
          <Link href="/" className="font-semibold text-ink underline underline-offset-4">
            Back to Remedial One
          </Link>
        </p>
      </div>
    </main>
  );
}
