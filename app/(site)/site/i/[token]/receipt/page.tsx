import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReceiptDocument } from "@/components/document/receipt-document";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { getBusinessSettings, toIssuer } from "@/lib/business";

export const metadata: Metadata = {
  title: "Payment receipt",
  robots: { index: false, follow: false },
};

/** Linked from the receipt email: everything received against the invoice, ready to print. */
export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [invoice, settings] = await Promise.all([
    db.query.invoices.findFirst({
      where: eq(invoices.publicToken, token),
      with: { customer: true, payments: true },
    }),
    getBusinessSettings(),
  ]);
  if (!invoice || invoice.status === "draft") notFound();

  const received = invoice.payments
    .filter((payment) => payment.status === "captured")
    .sort(
      (a, b) =>
        (a.paidAt ?? a.createdAt).getTime() -
        (b.paidAt ?? b.createdAt).getTime(),
    );
  if (received.length === 0) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-12 sm:px-8 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button
          variant="ghost"
          nativeButton={false}
          render={<Link href={`/site/i/${token}`} />}
          className="-ml-2 text-muted-foreground"
        >
          View invoice
        </Button>
        <PrintButton label="Print / save PDF" />
      </div>
      <ReceiptDocument
        issuer={toIssuer(settings)}
        invoiceNumber={invoice.invoiceNumber}
        customer={invoice.customer}
        currency={invoice.currency}
        total={invoice.total}
        payments={received}
      />
    </div>
  );
}
