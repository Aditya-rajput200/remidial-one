import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { loadAccessibleInvoice, loadInvoiceExtras, type InvoiceLine } from "@/lib/payments/invoices";
import { formatMinor } from "@/lib/payments/razorpay";
import { PrintButton } from "@/components/billing/PrintButton";

/**
 * A payment receipt / invoice. Rendered server-side so a parent with no
 * dashboard can open it straight from their email; "Download PDF" uses the
 * browser's Save-as-PDF. Seller details and tax are printed exactly as an
 * admin configured them at the time of issue (Invoice.sellerSnapshot) — the
 * app never invents a GSTIN or tax rate.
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
  const extras = await loadInvoiceExtras(id);

  const lines = (invoice.lineItems as unknown as InvoiceLine[]) ?? [];
  const pkg = invoice.studentPackage;
  const seller = extras?.seller ?? null;
  const fmt = (m: number) => formatMinor(m, invoice.currency);
  const dateOpts = { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" } as const;
  const hasTax = (extras?.taxMinor ?? 0) > 0;

  return (
    <main className="mx-auto max-w-2xl print:max-w-none">
      <div className="mb-4 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <div className="rounded-2xl border border-border bg-white p-8 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-lime-ink print:text-ink">{seller?.legalName || "Remedial One"}</p>
            {seller?.address ? <p className="mt-0.5 max-w-xs text-xs text-muted">{seller.address}</p> : null}
            {seller?.email || seller?.phone ? <p className="text-xs text-muted">{[seller.email, seller.phone].filter(Boolean).join(" · ")}</p> : null}
            {seller?.taxId ? <p className="text-xs text-muted">GSTIN {seller.taxId}</p> : null}
            <h1 className="mt-2 text-2xl font-semibold text-ink">{hasTax ? "Tax invoice" : "Payment receipt"}</h1>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-ink">{invoice.number}</p>
            <p className="text-muted">{new Date(invoice.issuedAt).toLocaleDateString("en-IN", dateOpts)}</p>
            {extras?.paymentStatus ? <p className="mt-1 text-xs font-semibold uppercase text-success">{extras.paymentStatus === "PAID" ? "Paid" : extras.paymentStatus.replace(/_/g, " ").toLowerCase()}</p> : null}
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
            <dd className="text-ink">
              {pkg.student.user.name}
              {extras?.studentCode ? <span className="text-muted"> · {extras.studentCode}</span> : null}
            </dd>
            <dd className="text-sm text-muted">
              {pkg.name} · {pkg.classesPurchased} classes
              {pkg.validUntil ? ` · valid to ${new Date(pkg.validUntil).toLocaleDateString("en-IN", dateOpts)}` : ""}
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
                <td className="py-3 text-right text-ink">{line.amountMinor < 0 ? `− ${fmt(-line.amountMinor)}` : fmt(line.amountMinor)}</td>
              </tr>
            ))}
            {hasTax ? (
              (extras?.taxBreakdown ?? [{ label: "Tax", rateBps: 0, amountMinor: extras!.taxMinor }]).map((t, i) => (
                <tr key={`tax-${i}`} className="border-t border-border text-muted">
                  <td className="py-2">
                    {t.label}
                    {t.rateBps ? ` @ ${t.rateBps / 100}%` : ""} (included)
                  </td>
                  <td className="py-2 text-right">{fmt(t.amountMinor)}</td>
                </tr>
              ))
            ) : null}
            <tr className="border-t-2 border-border-strong">
              <td className="py-3 font-semibold text-ink">Total paid</td>
              <td className="py-3 text-right text-lg font-semibold text-ink">{fmt(invoice.totalMinor)}</td>
            </tr>
          </tbody>
        </table>

        <div className="border-t border-border pt-6 text-xs text-muted">
          {invoice.payment ? (
            <p>
              Paid via Razorpay{extras?.paymentMethod ? ` (${extras.paymentMethod.toUpperCase()})` : ""}
              {invoice.payment.providerPaymentId ? ` · reference ${invoice.payment.providerPaymentId}` : ""}
              {invoice.payment.verifiedAt ? ` · verified ${new Date(invoice.payment.verifiedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}
            </p>
          ) : null}
          {!hasTax ? <p className="mt-2">No tax is charged on this receipt.</p> : null}
          {seller?.invoiceFooter ? <p className="mt-2">{seller.invoiceFooter}</p> : null}
        </div>
      </div>

      <p className="mt-6 text-center text-sm print:hidden">
        <Link href="/" className="font-semibold text-ink underline underline-offset-4">
          Back to Remedial One
        </Link>
      </p>
    </main>
  );
}
