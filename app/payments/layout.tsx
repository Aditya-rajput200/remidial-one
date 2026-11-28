import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Receipts and the payment landing page are reachable by parents who have no
// dashboard yet (that arrives in Phase 9), so they sit outside the role-gated
// trees and authorize per record instead — see lib/payments/invoices.ts.
export default function PaymentsLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-surface px-4 py-10">{children}</div>;
}
