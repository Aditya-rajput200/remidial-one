import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { loadAccessibleInvoice, type InvoiceLine } from "@/lib/payments/invoices";
import { formatMinor } from "@/lib/payments/razorpay";

/**
 * A payment receipt. Rendered server-side so a parent with no dashboard can
 * open it straight from their email and print it, with no client JS.
 */
export default async function ReceiptPage(props: PageProps<"/payments/receipt/[id]">) {
  const { id } = await props.params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?redirect=/payments/receipt/${id}`);

  let invoice: Awaited<ReturnType<typeof loadAccessibleInvoice>>;
  try {
    invoice = await loadAccessibleInvoice(id, user);
  } catch (error) {
    // A denial is indistinguishable from "doesn't exist", so this never
    // confirms that another family's receipt is real.
    if (error instanceof ForbiddenError) notFound();
    throw error;
  }

  const lines = (invoice.lineItems as unknown as InvoiceLine[]) ?? [];
  const pkg = invoice.studentPackage;

  return (
    <main className="mx-auto max-w-2xl">
      <div className="rounded-2xl border border-border bg-white p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-lime-ink">Remedial One</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">Payment receipt</h1>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-ink">{invoice.number}</p>
            <p className="text-muted">
              {new Date(invoice.issuedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        <dl className="grid gap-4 border-b border-border py-6 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-2">Billed to</dt>
            <dd className="text-ink">{invoice.billedToName}</dd>
            {invoice.billedToEmail ? <dd className="text-sm text-muted">{invoice.billedToEmail}</dd> : null}
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-2">Student</dt>
            <dd className="text-ink">{pkg.student.user.name}</dd>
            <dd className="text-sm text-muted">
              {pkg.classesPurchased} classes
              {pkg.validUntil
                ? ` · valid to ${new Date(pkg.validUntil).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : ""}
            </dd>
          </div>
        </dl>

        <table className="w-full py-6 text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-2">
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={index} className="border-t border-border">
                <td className="py-3 text-ink">{line.description}</td>
                <td className="py-3 text-right text-ink">{formatMinor(line.amountMinor, invoice.currency)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border-strong">
              <td className="py-3 font-semibold text-ink">Total paid</td>
              <td className="py-3 text-right text-lg font-semibold text-ink">
                {formatMinor(invoice.totalMinor, invoice.currency)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="border-t border-border pt-6 text-xs text-muted">
          {invoice.payment ? (
            <p>
              Paid via {invoice.payment.provider.toLowerCase()}
              {invoice.payment.providerPaymentId ? ` · reference ${invoice.payment.providerPaymentId}` : ""}
              {invoice.payment.verifiedAt
                ? ` · verified ${new Date(invoice.payment.verifiedAt).toLocaleString("en-IN")}`
                : ""}
            </p>
          ) : null}
          <p className="mt-2">This receipt carries no tax breakdown. Ask us if you need a GST invoice.</p>
        </div>
      </div>

      <p className="mt-6 text-center text-sm">
        <Link href="/" className="font-semibold text-ink underline underline-offset-4">
          Back to Remedial One
        </Link>
      </p>
    </main>
  );
}
