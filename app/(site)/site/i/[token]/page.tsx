import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/document/invoice-document";
import { PageHeader } from "@/components/page-header";
import { PaymentHistoryCard } from "@/components/payment-history-card";
import { PrintButton } from "@/components/print-button";
import { RazorpayCheckout } from "@/components/razorpay-checkout";
import { InvoiceStatusBadge } from "@/components/status-badge";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { getBusinessSettings, toIssuer } from "@/lib/business";
import { formatMoney } from "@/lib/format";
import { isPayableStatus } from "@/lib/invoice-state";
import { capturedTotal } from "@/lib/payments";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { invoiceStampWords } from "@/lib/status-maps";

export const metadata: Metadata = {
  title: "Your invoice",
  robots: { index: false, follow: false },
};

/** The emailed invoice link: view, pay online without an account, and see what's been paid. */
export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [invoice, settings] = await Promise.all([
    db.query.invoices.findFirst({
      where: eq(invoices.publicToken, token),
      with: { customer: true, items: true, payments: true },
    }),
    getBusinessSettings(),
  ]);
  if (!invoice || invoice.status === "draft") notFound();

  const paid = capturedTotal(invoice.payments);
  const balance = Math.max(0, Number(invoice.total) - paid);
  const payable = isPayableStatus(invoice.status) && balance > 0;
  const statusBadge = (
    <InvoiceStatusBadge
      status={invoice.status}
      total={invoice.total}
      paid={paid}
    />
  );

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12 sm:px-8 print:p-0">
      <PageHeader
        className="print:hidden"
        eyebrow={`Invoice for ${invoice.customer?.name ?? "you"}`}
        title={invoice.invoiceNumber}
        meta={statusBadge}
        actions={
          <>
            <PrintButton />
            {payable && (
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Balance due</p>
                  <p className="font-display text-xl font-bold tabular">
                    {formatMoney(balance, invoice.currency)}
                  </p>
                </div>
                {isRazorpayConfigured() && invoice.customer && (
                  <RazorpayCheckout
                    invoiceId={invoice.id}
                    customerName={invoice.customer.name}
                    customerEmail={invoice.customer.email}
                    endpoints={{
                      order: `/api/site/invoices/${token}/order`,
                      verify: `/api/site/invoices/${token}/verify`,
                    }}
                  />
                )}
              </div>
            )}
          </>
        }
      />

      <InvoiceDocument
        tone={invoice.status === "overdue" ? "alert" : "default"}
        status={statusBadge}
        issuer={toIssuer(settings)}
        doc={{
          kind: "invoice",
          currency: invoice.currency,
          number: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customer: invoice.customer,
          createdAt: invoice.createdAt,
          dateLimit: invoice.dueDate,
          items: invoice.items,
          subtotal: invoice.subtotal,
          tax: invoice.tax,
          total: invoice.total,
          paid,
          notes: invoice.notes,
          stamp: invoiceStampWords[invoice.status] ?? "Issued",
        }}
      />

      <PaymentHistoryCard
        payments={invoice.payments}
        receiptHref={`/site/i/${token}/receipt`}
      />
    </div>
  );
}
