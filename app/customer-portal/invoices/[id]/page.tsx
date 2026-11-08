import { and, eq, ne } from "drizzle-orm";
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
import { getPortalCustomer } from "@/lib/customer-profile";
import { parseId } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { isPayableStatus } from "@/lib/invoice-state";
import { capturedTotal } from "@/lib/payments";
import { invoiceStampWords } from "@/lib/status-maps";

export default async function CustomerInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = parseId((await params).id);
  const { customer } = await getPortalCustomer();
  const settings = await getBusinessSettings();
  if (!customer) notFound();

  const invoice = await db.query.invoices.findFirst({
    where: and(
      eq(invoices.id, id),
      eq(invoices.customerId, customer.id),
      ne(invoices.status, "draft"),
    ),
    with: { items: true, payments: true },
  });
  if (!invoice) notFound();

  const { currency } = invoice;
  const paid = capturedTotal(invoice.payments);
  const balance = Math.max(0, Number(invoice.total) - paid);
  const isPayable = isPayableStatus(invoice.status) && balance > 0;

  const statusBadge = (
    <InvoiceStatusBadge
      status={invoice.status}
      total={invoice.total}
      paid={paid}
    />
  );

  return (
    <div className="space-y-10">
      <PageHeader
        className="print:hidden"
        back={{ href: "/customer-portal/invoices", label: "Back to invoices" }}
        eyebrow="Invoice"
        title={invoice.invoiceNumber}
        meta={statusBadge}
        actions={
          <>
            <PrintButton />
            {isPayable && (
              <div className="flex items-center gap-4">
                <p className="text-right text-sm text-muted-foreground">
                  Balance due
                  <span className="block font-display text-xl font-bold tabular text-foreground">
                    {formatMoney(balance, currency)}
                  </span>
                </p>
                <RazorpayCheckout
                  invoiceId={invoice.id}
                  customerName={customer.name}
                  customerEmail={customer.email}
                />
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
          currency,
          kind: "invoice",
          number: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customer,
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
        receiptHref={`/site/i/${invoice.publicToken}/receipt`}
      />
    </div>
  );
}
