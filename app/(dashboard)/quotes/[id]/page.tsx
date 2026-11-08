import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sendLinkOnWhatsApp } from "@/actions/inbox";
import {
  acceptQuote,
  convertQuoteToInvoice,
  rejectQuote,
  sendQuote,
} from "@/actions/quotes";
import { CopyButton } from "@/components/copy-button";
import { InvoiceDocument } from "@/components/document/invoice-document";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { customers, invoices, quoteItems } from "@/db/schema";
import { appUrl, getBusinessSettings, toIssuer } from "@/lib/business";
import { parseId, requireStaff } from "@/lib/dal";
import { can, findScopedQuote } from "@/lib/permissions";
import {
  quoteStampWords,
  quoteStatusLabels,
  quoteStatusVariants,
} from "@/lib/status-maps";

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireStaff();
  const id = parseId((await params).id);

  const quote = await findScopedQuote(viewer, id);
  if (!quote) notFound();

  const [customer, items, existingInvoice, settings] = await Promise.all([
    db.query.customers.findFirst({ where: eq(customers.id, quote.customerId) }),
    db.select().from(quoteItems).where(eq(quoteItems.quoteId, id)),
    db.query.invoices.findFirst({ where: eq(invoices.quoteId, id) }),
    getBusinessSettings(),
  ]);

  const statusBadge = (
    <GenericStatusBadge
      status={quote.status}
      labels={quoteStatusLabels}
      variants={quoteStatusVariants}
    />
  );

  return (
    <div className="space-y-10">
      <PageHeader
        className="print:hidden"
        back={{ href: "/quotes", label: "Back to quotes" }}
        eyebrow="Quotation"
        title={quote.quoteNumber}
        meta={statusBadge}
        actions={
          <>
            <PrintButton />
            {quote.status !== "draft" && (
              <CopyButton
                value={appUrl(`/site/q/${quote.publicToken}`)}
                label="Customer link"
              />
            )}
            {quote.status === "draft" && (
              <>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/quotes/${quote.id}/edit`} />}
                >
                  Edit
                </Button>
                <MutationForm
                  action={sendQuote.bind(null, quote.id)}
                  label="Send quote"
                  successMessage="Quote sent"
                  variant="default"
                  size="default"
                />
              </>
            )}
            {quote.status === "sent" && (
              <>
                <MutationForm
                  action={sendLinkOnWhatsApp.bind(null, "quote", quote.id)}
                  label="Send on WhatsApp"
                  successMessage="Quote link sent on WhatsApp"
                  size="default"
                />
                <MutationForm
                  action={acceptQuote.bind(null, quote.id)}
                  label="Mark accepted"
                  successMessage="Quote marked accepted"
                  variant="default"
                  size="default"
                />
                <MutationForm
                  action={rejectQuote.bind(null, quote.id)}
                  label="Mark rejected"
                  successMessage="Quote marked rejected"
                  variant="destructive"
                  size="default"
                />
              </>
            )}
            {quote.status === "accepted" &&
              !existingInvoice &&
              can.manageInvoices(viewer) && (
                <MutationForm
                  action={convertQuoteToInvoice.bind(null, quote.id)}
                  label="Convert to invoice"
                  successMessage="Invoice created"
                  variant="default"
                  size="default"
                />
              )}
          </>
        }
      />

      <InvoiceDocument
        status={statusBadge}
        issuer={toIssuer(settings)}
        aside={
          existingInvoice ? (
            <>
              Converted to invoice{" "}
              <Link
                href={`/invoices/${existingInvoice.id}`}
                className="text-link hover:underline"
              >
                {existingInvoice.invoiceNumber}
              </Link>
            </>
          ) : undefined
        }
        doc={{
          kind: "quote",
          currency: quote.currency,
          number: quote.quoteNumber,
          customerId: quote.customerId,
          customer: customer ?? null,
          createdAt: quote.createdAt,
          dateLimit: quote.validUntil,
          items,
          subtotal: quote.subtotal,
          tax: quote.tax,
          total: quote.total,
          notes: quote.notes,
          stamp: quoteStampWords[quote.status] ?? "Quoted",
        }}
      />
    </div>
  );
}
